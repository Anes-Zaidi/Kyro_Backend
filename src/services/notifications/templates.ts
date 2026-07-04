import type { Enums } from "../../types/database.types";
import type { PushPayload } from "./push";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

function shell(title: string, body: string, cta?: { label: string; href: string }) {
  return `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#1c1917;">
    <div style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#b45309;font-weight:600;">Kyro</div>
    <h1 style="font-size:20px;margin:12px 0 8px;">${title}</h1>
    <p style="font-size:15px;line-height:1.6;color:#44403c;margin:0 0 20px;">${body}</p>
    ${
      cta
        ? `<a href="${cta.href}" style="display:inline-block;background:#b45309;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600;">${cta.label}</a>`
        : ""
    }
    <p style="font-size:12px;color:#a8a29e;margin-top:28px;">You're receiving this because notifications are enabled in your Kyro settings.</p>
  </div>`;
}

export interface NotificationContent {
  emailSubject: string;
  emailHtml: string;
  push: PushPayload;
}

export interface TemplateInput {
  trigger: Enums<"notification_trigger">;
  title?: string;
  detail?: string;
  count?: number;
}

export function buildNotification(input: TemplateInput): NotificationContent {
  switch (input.trigger) {
    case "reminder": {
      const title = input.title ?? "Reminder";
      return {
        emailSubject: `Reminder: ${title}`,
        emailHtml: shell("Reminder", title, {
          label: "Open Kyro",
          href: `${APP_URL}/tasks`,
        }),
        push: { title: "Reminder", body: title, url: "/tasks", tag: "reminder" },
      };
    }
    case "plan_ready": {
      const detail = input.detail ?? "Your schedule for today is ready.";
      return {
        emailSubject: "Your Kyro plan is ready",
        emailHtml: shell("Today's plan is ready", detail, {
          label: "View plan",
          href: `${APP_URL}/today`,
        }),
        push: {
          title: "Your plan is ready",
          body: detail,
          url: "/today",
          tag: "plan_ready",
        },
      };
    }
    case "deadline": {
      const title = input.title ?? "A deadline is approaching";
      return {
        emailSubject: `Deadline approaching: ${title}`,
        emailHtml: shell("Deadline approaching", title, {
          label: "Review it",
          href: `${APP_URL}/tasks`,
        }),
        push: {
          title: "Deadline approaching",
          body: title,
          url: "/tasks",
          tag: "deadline",
        },
      };
    }
    case "evening_reflection": {
      const detail = input.detail ?? "How did today feel? Your journal is open.";
      return {
        emailSubject: "Time to reflect",
        emailHtml: shell("Evening reflection", detail, {
          label: "Open journal",
          href: `${APP_URL}/today`,
        }),
        push: {
          title: "Evening reflection",
          body: detail,
          url: "/today",
          tag: "evening_reflection",
        },
      };
    }
    case "daily_digest": {
      const detail =
        input.detail ??
        "Here's a quick look at your day. Open Kyro to see your full plan.";
      return {
        emailSubject: "Your day at a glance",
        emailHtml: shell("Good morning", detail, {
          label: "Start your day",
          href: `${APP_URL}/today`,
        }),
        push: {
          title: "Your day at a glance",
          body: detail,
          url: "/today",
          tag: "daily_digest",
        },
      };
    }
  }
}
