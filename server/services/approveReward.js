const { POINTS } = require("./campusAssistant");

async function approveReward({ campusId, reviewerId, kind, id, claimId }, { Report, Item, Claim, Reward }) {
  const key = [campusId, kind, id.toLowerCase()].join(":");
  const alreadyAwarded = { status: 200, message: "Points were already awarded for this contribution." };
  if (await Reward.exists({ _id: key })) return alreadyAwarded;

  const source = kind === "report"
    ? await Report.findOne({ tenantId: campusId, _id: id, status: "Resolved" }).lean()
    : await Item.findOne({ tenantId: campusId, _id: id, status: "Resolved" }).lean();
  if (!source) return { status: 409, message: "The contribution must be resolved on this campus." };
  let beneficiary = kind === "report" ? source.reportedBy : source.postedBy;
  if (kind === "return" && source.itemType === "Lost") {
    if (typeof claimId !== "string" || !/^[a-f0-9]{24}$/i.test(claimId)) {
      return { status: 400, message: "Select the response from the finder who returned this item." };
    }
    const claim = await Claim.findOne({ tenantId: campusId, _id: claimId, item: source._id, claimType: "FoundResponse", status: { $ne: "Rejected" } }).lean();
    if (!claim || String(claim.claimedBy) === String(source.postedBy)) {
      return { status: 409, message: "A matching finder response is required." };
    }
    beneficiary = claim.claimedBy;
  }
  if (String(beneficiary) === String(reviewerId)) {
    return { status: 403, message: "Another campus admin must review your contribution." };
  }
  try {
    await Reward.create({
      _id: key, beneficiary, approvedBy: reviewerId, kind,
      title: source.title, points: POINTS[kind]
    });
  } catch (error) {
    if (error.code === 11000 && await Reward.exists({ _id: key })) return alreadyAwarded;
    throw error;
  }
  return { status: 201, message: `${POINTS[kind]} campus points awarded.`, beneficiary };
}

module.exports = { approveReward };
