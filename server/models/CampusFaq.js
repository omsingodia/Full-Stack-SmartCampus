const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  question: { type: String, required: true, maxlength: 200 },
  answer: { type: String, required: true, maxlength: 1600 }
}, { timestamps: true });
schema.plugin(require("../tenancy/tenantScopePlugin"));
schema.index({ tenantId: 1, question: 1 }, { unique: true });
module.exports = mongoose.model("CampusFaq", schema);
