const express = require("express");
const multer = require("multer");
const mongoose = require("mongoose");
const Community = require("../models/Community");
const { protect } = require("../middleware/auth");
const schema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, required:true, index:true },
  filename: String, bytes: Number, data: {type: Buffer, select:false}, uploadedBy: mongoose.Schema.Types.ObjectId
}, {timestamps:true});
schema.plugin(require("../tenancy/tenantScopePlugin"));
const File = mongoose.model("ClassFile",schema);
const upload = multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:0}});
const router = express.Router({mergeParams:true});
router.use(protect, async (req,res,next)=>{
  if (!mongoose.isObjectIdOrHexString(req.params.groupId)) return res.sendStatus(404);
  const group=await Community.findOne({_id:req.params.groupId,$or:[{owner:req.user._id},{members:req.user._id}]}).select("_id").lean();
  if (!group) return res.status(403).json({message:"Class membership required."});
  next();
});
router.get("/",async(req,res)=>res.json(await File.find({community:req.params.groupId}).select("filename bytes createdAt").sort({createdAt:-1}).limit(100).lean()));
router.post("/",upload.single("file"),async(req,res)=>{
  const f=req.file;
  if (!f || !/\.pdf$/i.test(f.originalname) || f.mimetype !== "application/pdf" || f.buffer.subarray(0,5).toString() !== "%PDF-")
    return res.status(400).json({message:"Select a PDF document up to 5 MB."});
  const file=await File.create({community:req.params.groupId,filename:f.originalname.slice(-150),bytes:f.size,data:f.buffer,uploadedBy:req.user._id});
  res.status(201).json({id:file._id});
});
router.get("/:fileId",async(req,res)=>{
  if (!mongoose.isObjectIdOrHexString(req.params.fileId)) return res.sendStatus(404);
  const f=await File.findOne({_id:req.params.fileId,community:req.params.groupId}).select("+data");
  if (!f) return res.sendStatus(404);
  res.set("Cache-Control","private, no-store").attachment(f.filename).type("application/pdf").send(f.data);
});
router.use((error,req,res,next)=>error instanceof multer.MulterError ? res.status(error.code==="LIMIT_FILE_SIZE"?413:400).json({message:"Upload one PDF up to 5 MB."}):next(error));
module.exports=router;
