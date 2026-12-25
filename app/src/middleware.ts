import type { MiddlewareHandler } from "astro";
import { env } from "cloudflare:workers";

// API URLs
const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAILGUN_API_URL = "https://api.mailgun.net/v3";

// Validation constants
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGE_LENGTH = 2000;
const TURNSTILE_ERROR_CODES = new Set([
  "missing-input-secret",
  "invalid-input-secret",
  "missing-input-response",
  "invalid-input-response",
  "bad-request",
  "timeout-or-duplicate",
  "internal-error",
]);

// Route and configuration
const CONTACT_ROUTE = "/contact";
const CONTACT_EMAIL = "contact@hassett.io";
const MAILGUN_USERNAME = "api";
const SUCCESS_REDIRECT_URL = "/contact?success=true";
const HTTP_STATUS = {
  SEE_OTHER: 303,
  INTERNAL_SERVER_ERROR: 500,
} as const;

// Form field names
const FORM_FIELDS = {
  NAME: "name",
  EMAIL: "email",
  MESSAGE: "message",
  TURNSTILE: "cf-turnstile-response",
} as const;

// Error messages
const ERROR_MESSAGES = {
  VALIDATION: {
    NAME_REQUIRED: "Please enter your name.",
    EMAIL_INVALID: "Please enter a valid email.",
    MESSAGE_REQUIRED: "Please enter a message.",
    MESSAGE_TOO_LONG: (max: number) =>
      `Message must be ${max} characters or fewer.`,
  },
  SERVER: {
    TURNSTILE_FAILED: "Turnstile verification failed",
    MAILGUN_FAILED: "Mailgun failed to send",
  },
} as const;

interface ContactField {
  value: string;
  error: string;
}

interface ContactData {
  name: ContactField;
  email: ContactField;
  message: ContactField;
  serverError: boolean;
}

interface TurnstileVerificationResult {
  success: boolean;
  [key: string]: unknown;
}

function validateContactData(contact: ContactData): boolean {
  if (typeof contact.name.value !== "string" || contact.name.value.length < 1) {
    contact.name.error = ERROR_MESSAGES.VALIDATION.NAME_REQUIRED;
  }
  if (
    typeof contact.email.value !== "string" ||
    !EMAIL_REGEX.test(contact.email.value)
  ) {
    contact.email.error = ERROR_MESSAGES.VALIDATION.EMAIL_INVALID;
  }
  if (contact.message.value.length < 1) {
    contact.message.error = ERROR_MESSAGES.VALIDATION.MESSAGE_REQUIRED;
  } else if (contact.message.value.length > MAX_MESSAGE_LENGTH) {
    contact.message.error =
      ERROR_MESSAGES.VALIDATION.MESSAGE_TOO_LONG(MAX_MESSAGE_LENGTH);
  }

  return Object.values(contact).some(
    (field) => typeof field === "object" && "error" in field && field.error,
  );
}

async function verifyTurnstile(
  secret: string,
  response: string | null,
  remoteip: string | null,
): Promise<TurnstileVerificationResult> {
  const result = await fetch(TURNSTILE_VERIFY_URL, {
    body: JSON.stringify({ secret, response, remoteip }),
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return result.json() as Promise<TurnstileVerificationResult>;
}

async function sendEmail(
  apiKey: string,
  domain: string,
  contact: ContactData,
): Promise<Response> {
  const formData = new FormData();
  formData.set("from", `postmaster@${domain}`);
  formData.set("to", CONTACT_EMAIL);
  formData.set("subject", `Contact Form Submission: ${contact.name.value}`);
  formData.set(
    "text",
    `Name: ${contact.name.value}\nEmail: ${contact.email.value}\nMessage: ${contact.message.value}`,
  );

  return fetch(`${MAILGUN_API_URL}/${encodeURIComponent(domain)}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${MAILGUN_USERNAME}:${apiKey}`)}`,
    },
    body: formData,
  });
}

export const onRequest: MiddlewareHandler = async (context, next) => {
  const { request, locals, redirect } = context;
  const url = new URL(request.url);

  // Only handle POST requests to /contact
  if (request.method === "POST" && url.pathname === CONTACT_ROUTE) {
    const contact: ContactData = {
      name: { value: "", error: "" },
      email: { value: "", error: "" },
      message: { value: "", error: "" },
      serverError: false,
    };
    let stage: "form" | "turnstile" | "mailgun" | "redirect" = "form";
    let reason: "unexpected" | "turnstile_rejected" | "mailgun_rejected" =
      "unexpected";
    let status: number | undefined;
    let turnstileCodes: string[] | undefined;

    try {
      // Get the form data
      const formData = await request.formData();
      const name = formData.get(FORM_FIELDS.NAME);
      const email = formData.get(FORM_FIELDS.EMAIL);
      const message = formData.get(FORM_FIELDS.MESSAGE);
      contact.name.value = typeof name === "string" ? name : "";
      contact.email.value = typeof email === "string" ? email : "";
      contact.message.value = typeof message === "string" ? message : "";

      // Validate the data
      const hasErrors = validateContactData(contact);
      if (hasErrors) {
        locals.contact = contact;
        return next();
      }

      // Verify Turnstile
      stage = "turnstile";
      const result = await verifyTurnstile(
        env.TURNSTILE_SECRET_KEY,
        formData.get(FORM_FIELDS.TURNSTILE) as string,
        request.headers.get("CF-Connecting-IP"),
      );
      if (!result.success) {
        reason = "turnstile_rejected";
        if (Array.isArray(result["error-codes"])) {
          turnstileCodes = result["error-codes"].filter(
            (code: unknown): code is string =>
              typeof code === "string" && TURNSTILE_ERROR_CODES.has(code),
          );
        }
        throw new Error(ERROR_MESSAGES.SERVER.TURNSTILE_FAILED);
      }

      // Send the email
      stage = "mailgun";
      const response = await sendEmail(
        env.MAILGUN_API_KEY,
        env.MAILGUN_DOMAIN,
        contact,
      );
      status = response.status;
      if (!response.ok) {
        reason = "mailgun_rejected";
        throw new Error(ERROR_MESSAGES.SERVER.MAILGUN_FAILED);
      }
      console.log({ event: "contact.accepted", status });

      // Redirect to success page
      stage = "redirect";
      status = undefined;
      return redirect(SUCCESS_REDIRECT_URL, HTTP_STATUS.SEE_OTHER);
    } catch (error) {
      console.error({
        event: "contact.failed",
        stage,
        reason,
        status,
        turnstileCodes,
        errorType:
          error instanceof TypeError
            ? "TypeError"
            : error instanceof Error
              ? "Error"
              : "NonError",
      });

      // Preserve form data and add server error flag
      contact.serverError = true;
      locals.contact = contact;

      // Return response with 500 status and render the page
      const response = await next();
      return new Response(response.body, {
        status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
        statusText: "Internal Server Error",
        headers: response.headers,
      });
    }
  }

  // For all other requests, continue to the page
  return next();
};
