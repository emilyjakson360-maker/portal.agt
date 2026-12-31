export function supabaseError(error: { message: string; code?: string | undefined }): Error {
  if (error.code === "23505") return new Error("This value has already been used.");
  if (error.code === "42501" || error.code === "PGRST301")
    return new Error("Please sign in again to continue.");
  if (error.message.includes("fetch") || error.message.includes("Network")) {
    return new Error("Cannot reach Supabase. Check your connection and try again.");
  }
  return new Error(error.message);
}
