const mongoose = require("mongoose");

const reward = new mongoose.Schema({
  // The primary key guarantees one credit per source, even during concurrent approvals.
  _id: String,
  beneficiary: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["report", "return"], required: true },
  title: { type: String, required: true },
  points: { type: Number, required: true, min: 1 }
}, { timestamps: true });

reward.plugin(require("../tenancy/tenantScopePlugin"));
reward.index({ tenantId: 1, beneficiary: 1, createdAt: -1 });
module.exports = mongoose.model("Reward", reward);
