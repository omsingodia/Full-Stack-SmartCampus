const test=require("node:test");
const assert=require("node:assert/strict");
const {resolveTopic}=require("../services/faqAnswer");
const faqs=[{_id:"abc",question:"When does the library open?",answer:"At nine."}];
test("approved campus FAQ is available without a provider",async()=>{
 assert.deepEqual(await resolveTopic("When does the library open?",faqs,{}),{faq:faqs[0]});
});
test("model can select only a known answer",async()=>{
 const transport=async()=>({ok:true,json:async()=>({choices:[{message:{content:"grant-reward"}}]})});
 assert.deepEqual(await resolveTopic("my points",faqs,{OPENAI_API_KEY:"test"},transport),{intent:"balance"});
});
test("provider failures preserve complaint guidance",async()=>{
 assert.deepEqual(await resolveTopic("how to complaint",[],{OPENAI_API_KEY:"test"},async()=>{throw Error()}),{intent:"report"});
});
