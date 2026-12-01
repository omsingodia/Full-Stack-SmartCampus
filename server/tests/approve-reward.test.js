const test = require("node:test");
const assert = require("node:assert/strict");
const { approveReward } = require("../services/approveReward");

const id = "a".repeat(24);
const claimId = "b".repeat(24);
const request = { kind: "report", id, campusId: "campus-a", reviewerId: "admin" };
const source = { _id: id, tenantId: "campus-a", status: "Resolved", title: "Broken fan", reportedBy: "student" };

function setup({ reports = [], items = [], claims = [] } = {}) {
  const ledger = new Map();
  const collection = rows => ({
    findOne: query => ({ lean: async () => rows.find(row => Object.entries(query).every(([field, value]) =>
      typeof value === "object" ? row[field] !== value.$ne : row[field] === value
    )) })
  });
  return {
    ledger, Report: collection(reports), Item: collection(items), Claim: collection(claims),
    Reward: {
      exists: async ({ _id }) => ledger.has(_id),
      create: async entry => {
        if (ledger.has(entry._id)) throw Object.assign(new Error("Duplicate key"), { code: 11000 });
        ledger.set(entry._id, entry);
      }
    }
  };
}
test("concurrent approvals and a later retry credit exactly one report", async () => {
  const db = setup({ reports: [source] });
  const results = await Promise.all([approveReward(request, db), approveReward(request, db)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
  assert.equal((await approveReward(request, db)).status, 200);
  assert.equal(db.ledger.size, 1);
  const [credit] = db.ledger.values();
  assert.equal(credit.points, 10);
  assert.equal(credit.beneficiary, "student");
  assert.equal(credit.approvedBy, "admin");
});
test("an unresolved, foreign-campus or self-reviewed report cannot earn points", async () => {
  for (const [change, status] of [[{ status: "Submitted" }, 409], [{ tenantId: "campus-b" }, 409], [{ reportedBy: "admin" }, 403]]) {
    const db = setup({ reports: [{ ...source, ...change }] });
    assert.equal((await approveReward(request, db)).status, status);
    assert.equal(db.ledger.size, 0);
  }
});
test("an admin-confirmed handover from a Found post credits its finder", async () => {
  const db = setup({ items: [{ ...source, itemType: "Found", postedBy: "finder" }] });
  const result = await approveReward({ ...request, kind: "return" }, db);
  assert.equal(result.beneficiary, "finder");
  assert.equal([...db.ledger.values()][0].points, 25);
});
test("a Lost post credits the selected finder instead of the post's author", async () => {
  const items = [{ ...source, itemType: "Lost", postedBy: "owner" }];
  const claim = { _id: claimId, item: id, tenantId: "campus-a", claimType: "FoundResponse", status: "Pending", claimedBy: "finder" };
  const params = { ...request, kind: "return", claimId };
  const db = setup({ items, claims: [claim] });
  assert.equal((await approveReward(params, db)).beneficiary, "finder");
  for (const change of [{ status: "Rejected" }, { item: "other" }, { tenantId: "campus-b" }, { claimedBy: "owner" }]) {
    const invalid = setup({ items, claims: [{ ...claim, ...change }] });
    assert.equal((await approveReward(params, invalid)).status, 409);
    assert.equal(invalid.ledger.size, 0);
  }
});
