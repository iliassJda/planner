/** What people can be notified about, and can turn off in their settings. */
export const NOTIFICATION_KINDS = ["shifts", "weeks", "template", "reminder"] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
