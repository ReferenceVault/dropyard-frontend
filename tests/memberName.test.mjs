// node --test tests/memberName.test.mjs (npm test) — how a deleted member is
// named in notifications (lib/memberName.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { actorName, isDeletedMember, memberFirstName, memberName } from "../lib/memberName.ts";

test("a deleted account is a former member", () => {
  assert.equal(isDeletedMember("Deleted user"), true);
  assert.equal(isDeletedMember(" Deleted user "), true);
  assert.equal(isDeletedMember("Deleted"), false);
  assert.equal(isDeletedMember("Grace Adams"), false);
  assert.equal(isDeletedMember(null), false);
  assert.equal(actorName("Deleted user", "A buyer"), "A former member");
});

test("anyone else keeps their name, or the fallback", () => {
  assert.equal(actorName("Grace Adams", "A buyer"), "Grace Adams");
  assert.equal(actorName("", "A buyer"), "A buyer");
  assert.equal(actorName(undefined, "The seller"), "The seller");
});

test("in a name's place, a deleted account is Former member", () => {
  assert.equal(memberName("Deleted user"), "Former member");
  assert.equal(memberName("Former member"), "Former member");
  assert.equal(memberName("Grace Adams"), "Grace Adams");
  assert.equal(memberName("", "Buyer"), "Buyer");
  assert.equal(memberFirstName("Deleted user"), "Former member");
  assert.equal(memberFirstName("Grace Adams"), "Grace");
  assert.equal(memberFirstName(null, "the buyer"), "the buyer");
  assert.equal(isDeletedMember("Former member"), true);
  assert.equal(actorName("Former member", "A buyer"), "A former member");
});
