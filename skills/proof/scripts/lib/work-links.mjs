// Links are optional illustrations, never Git evidence. Restrict destinations to
// simple HTTPS pages without credentials, signed queries or Markdown delimiters.
// Never fetch a URL while rendering or validating a received document.
export function isWorkUrl(value) {
  if (typeof value !== "string" || !/^https:\/\/[a-z0-9.-]+(?:[\/#][a-z0-9._~/#-]*)?$/i.test(value)) return false;
  try {
    const { hostname } = new URL(value);
    const labels = hostname.split(".");
    return labels.length > 1 && /^[a-z]{2,}$/i.test(labels.at(-1)) &&
      !["local", "localhost", "internal"].includes(labels.at(-1)) &&
      labels.every(part => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part));
  } catch {
    return false;
  }
}
