import assert from "node:assert/strict";
import test from "node:test";
import { emailCode, pendingEmailCode } from "../src/lib/auth/contracts";

test("email codes accept pasted spaces and dashes, and nothing but digits", () => {
  assert.equal(emailCode.parse(" 123 456 "), "123456");
  assert.equal(emailCode.parse("1234-5678"), "12345678");
  for (const code of ["", "12345", "12345678901", "12a456", "१२३४५६"]) assert.equal(emailCode.safeParse(code).success, false, code);
});

test("a changed pending email request is refused", () => {
  const email = "reader@example.com";
  assert.equal(pendingEmailCode.safeParse({ type: "email", email }).success, true);
  assert.equal(pendingEmailCode.safeParse({ type: "invite", email }).success, false);
  assert.equal(pendingEmailCode.safeParse({ type: "recovery", email, role: "admin" }).success, false);
});
