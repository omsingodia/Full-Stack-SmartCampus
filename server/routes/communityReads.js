const router=require("express").Router();
const mongoose=require("mongoose");
const Community=require("../models/Community");
const schema=new mongoose.Schema({_id:String,user:mongoose.Schema.Types.ObjectId,group:mongoose.Schema.Types.ObjectId,seen:Date});
schema.plugin(require("../tenancy/tenantScopePlugin"));
const Read=mongoose.model("CommunityRead",schema);
router.use(require("../middleware/auth").protect);
router.get("/",async(req,res)=>res.json(await Read.find({user:req.user._id}).select("group seen").lean()));
router.post("/:id",async(req,res)=>{
 const {id}=req.params;const postId=req.body?.postId;
 if (![id,postId].every(v=>mongoose.isObjectIdOrHexString(v))) return res.sendStatus(400);
 const group=await Community.findOne({_id:id,$or:[{owner:req.user._id},{members:req.user._id}]}).select("posts._id posts.createdAt");
 const post=group?.posts.id(postId);
 if(!post)return res.sendStatus(404);
 const filter={_id:[req.campus._id,req.user._id,id].join(":")};
 const update={$max:{seen:post.createdAt},$setOnInsert:{user:req.user._id,group:id}};
 try{await Read.updateOne(filter,update,{upsert:true})}catch(e){if(e.code!==11000)throw e;await Read.updateOne(filter,{$max:{seen:post.createdAt}})}
 res.json({seen:post.createdAt});
});
module.exports=router;
