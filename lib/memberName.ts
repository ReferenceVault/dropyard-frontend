// How a member who has deleted their account is named. Their row keeps the
// name "Deleted user" (backend lib/accountDeletion.ts), which read badly
// ("Deleted user withdrew their offer", "Asked by Deleted U."). The phone app
// has the same rule (dropyard-mobile src/lib/format.ts).
//   - in a name's place (Q&A, chats, inbox, claims, history): "Former member",
//     no initial, no initials in the avatar, and no profile link;
//   - as the subject of a notification: "A former member withdrew …".

/** The name a deleted account keeps. */
export const DELETED_MEMBER_NAME = "Deleted user";

/** How a deleted account appears wherever a name would. */
export const FORMER_MEMBER = "Former member";

/** The person deleted their account (the stored name, or one already shown as "Former member"). */
export function isDeletedMember(name: string | null | undefined): boolean {
  const n = (name ?? "").trim();
  return n === DELETED_MEMBER_NAME || n === FORMER_MEMBER;
}

/** A name as shown: "Former member" for a deleted account, else the name (or the fallback when there's none). */
export function memberName(name: string | null | undefined, fallback = "A neighbour"): string {
  if (isDeletedMember(name)) return FORMER_MEMBER;
  return (name ?? "").trim() || fallback;
}

/** The subject of a notification: "A former member" for a deleted account, else the name (or the fallback). */
export function actorName(name: string | null | undefined, fallback: string): string {
  if (isDeletedMember(name)) return "A former member";
  return (name ?? "").trim() || fallback;
}

/** A first name for sentences ("Rate Grace"): "Former member" for a deleted account, else the first word (or the fallback). */
export function memberFirstName(name: string | null | undefined, fallback = "Neighbour"): string {
  if (isDeletedMember(name)) return FORMER_MEMBER;
  return (name ?? "").trim().split(/\s+/)[0] || fallback;
}
