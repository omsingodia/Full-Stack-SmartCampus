const express = require("express");
const { rateLimit } = require("express-rate-limit");
const mongoose = require("mongoose");
const { protect, authorize } = require("../middleware/auth");
const Report = require("../models/Report");
const Item = require("../models/LostFound");
const Claim = require("../models/LostFoundClaim");
const Reward = require("../models/Reward");
const { POINTS, answerQuestion } = require("../services/campusAssistant");

const { approveReward } = require("../services/approveReward");

const Faq = require("../models/CampusFaq");
const {resolveTopic} = require("../services/faqAnswer");
const router = express.Router();
router.use(protect);
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

router.get("/faqs", authorize("Admin"), async(req,res)=>res.json(await Faq.find().sort({question:1}).select("question answer").lean()));
router.get("/approvals", authorize("Admin"), async(req,res)=>{
  const recent = await Reward.find().sort({createdAt:-1}).limit(12)
    .select("title beneficiary points createdAt").populate("beneficiary","name").lean();
  res.json(recent);
});
router.post("/faqs", authorize("Admin"), async(req,res)=>{
  const {question,answer}=req.body||{};
  if(typeof question!=="string" || !question.trim() || question.length>200 || typeof answer!=="string" || !answer.trim() || answer.length>1600)
    return res.status(400).json({message:"Enter a question and an approved answer."});
  await Faq.findOneAndUpdate({question:question.trim()},{$set:{answer:answer.trim()}},{upsert:true,runValidators:true});
  res.json({success:true});
});
async function wallet(userId) {
  const [summary] = await Reward.aggregate([
    { $match: { beneficiary: userId } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: {
      balance: [{ $group: { _id: null, total: { $sum: "$points" } } }],
      recent: [{ $limit: 10 }, { $project: { title: 1, points: 1, kind: 1, createdAt: 1 } }]
    } }
  ]);
  return { total: summary?.balance[0]?.total || 0, recent: summary?.recent || [] };
}
router.get("/wallet", async (req, res) => res.json(await wallet(req.user._id)));

const limitQuestions = rateLimit({
  windowMs: 60000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false,
  keyGenerator: req => String(req.campus._id) + ":" + String(req.user._id),
  message: { message: "Too many questions. Try again in a minute." }
});
router.post("/ask", limitQuestions, async (req, res) => {
  const question = req.body?.question;
  if (typeof question !== "string" || !question.trim() || question.length > 400) {
    return res.status(400).json({ message: "Enter a question of 1 to 400 characters." });
  }
  const account = {
    wallet: () => wallet(req.user._id),
    reports: reference => {
      const filter = { reportedBy: req.user._id };
      if (reference) filter.reportId = reference;
      return Report.find(filter).sort({ createdAt: -1 }).limit(3).select("reportId title status").lean();
    }
  };
  if (/\bCC-\d+\b/i.test(question)) return res.json(await answerQuestion(question,account));
  const faqs = await Faq.find().sort({updatedAt:-1}).limit(100).select("question answer").lean();
  const topic = await resolveTopic(question,faqs);
  if(topic.faq) return res.json({reply:topic.faq.answer,label:"University FAQ"});
  res.json(await answerQuestion(question, account, topic.intent));
});

router.post("/rewards/:kind/:id", authorize("Admin"), async (req, res) => {
  const { kind, id } = req.params;
  if (!Object.hasOwn(POINTS, kind) || !mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: "Invalid reward source." });
  }
  const result = await approveReward({
    campusId: req.campus._id, reviewerId: req.user._id, kind, id, claimId: req.body?.claimId
  }, { Report, Item, Claim, Reward });
  if (result.beneficiary) {
    req.app.get("io")?.to(`rewards:${req.campus._id}:${result.beneficiary}`).emit("reward-updated");
  }
  res.status(result.status).json({ message: result.message });
});

module.exports = router;
