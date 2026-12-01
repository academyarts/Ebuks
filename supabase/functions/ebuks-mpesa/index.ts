import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {constants,createPublicKey,publicEncrypt} from "node:crypto";
import {Buffer} from "node:buffer";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{...cors,"Cache-Control":"no-store"}});
const env=(key:string)=>Deno.env.get(key)?.trim() || "";
const api="https://openapi.m-pesa.com/openapi/ipg/v2/vodacomLES/";
async function provider(path:string,bearer:string,payload?:object){
  const response=await fetch(api+path,{method:payload?"POST":"GET",headers:{Authorization:"Bearer "+bearer,
    Origin:env("MPESA_ORIGIN"),"Content-Type":"application/json"},body:payload&&JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
  const data=await response.json();
  return {ok:response.ok,data};
}
async function session(){
  const der=env("MPESA_PUBLIC_KEY").replace(/-----[^-]+-----|\s+/g,"");
  const key=createPublicKey({key:Buffer.from(der,"base64"),format:"der",type:"spki"});
  const encrypt=(text:string)=>publicEncrypt({key,padding:constants.RSA_PKCS1_PADDING},Buffer.from(text)).toString("base64");
  const {ok,data}=await provider("getSession/",encrypt(env("MPESA_API_KEY")));
  if(!ok || data.output_ResponseCode!=="INS-0" || !data.output_SessionID) throw Error("Provider session unavailable");
  return encrypt(data.output_SessionID);
}
Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response(null,{headers:cors});
  if(request.method!=="POST")return reply({},405);
  try{
    const sb=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false,autoRefreshToken:false}});
    const token=request.headers.get("Authorization")?.replace(/^Bearer /i,"");
    if(!token)return reply({},401);
    const {data:{user},error}=await sb.auth.getUser(token);
    if(error || !user)return reply({},401);
    const {action,phone}=await request.json();
    if(!["start","status"].includes(action))return reply({},400);
    const number=String(phone||"").replace(/[\s+-]/g,"").replace(/^(?:266)?([56]\d{7})$/,"266$1");
    if(action==="start" && !/^266[56]\d{7}$/.test(number))return reply({status:"invalid"});
    const configured=["MPESA_PUBLIC_KEY","MPESA_API_KEY","MPESA_SERVICE_PROVIDER_CODE","MPESA_ORIGIN"].every(k=>!!env(k));
    if(!configured)return reply({status:"unavailable"});
    async function order(begin:boolean){
      const {data,error}=await sb.rpc("ebuks_mpesa_order",{buyer:user!.id,begin_payment:begin});
      if(error)throw Error("Order unavailable");
      return data;
    }
    let current=await order(false);
    if(current.status==="paid" || (current.status==="ready" && action==="status"))return reply({status:current.status});
    if(current.status==="pending" && !current.reference)return reply({status:"pending",order:current.id});
    const bearer=await session();
    if(current.status==="ready")current=await order(true);
    if(current.status==="paid")return reply({status:"paid"});
    const pending={status:"pending",order:current.id};
    const code=env("MPESA_SERVICE_PROVIDER_CODE");
    if(current.fresh){
      const conversation=current.id.replaceAll("-","").toUpperCase();
      const {ok,data}=await provider("c2bPayment/singleStage/",bearer,{
        input_Amount:"500.00",input_CustomerMSISDN:number,input_Country:"LES",input_Currency:"LSL",input_ServiceProviderCode:code,
        input_TransactionReference:conversation.slice(0,12),input_ThirdPartyConversationID:conversation,input_PurchasedItemsDesc:"eBuks workspace"
      });
      if(ok && data.output_ResponseCode==="INS-0" && /^[A-Za-z0-9]{6,40}$/.test(data.output_TransactionID||"") &&
        (!data.output_ThirdPartyConversationID || data.output_ThirdPartyConversationID===conversation)){
        await sb.from("payment_orders").update({provider_reference:data.output_TransactionID}).eq("id",current.id).eq("status","pending").throwOnError();
      }else if(["INS-9","INS-15"].includes(data.output_ResponseCode)){
        await sb.from("payment_orders").update({status:"failed"}).eq("id",current.id).eq("status","pending").throwOnError();
        return reply({status:"declined"});
      }
      return reply(pending);
    }
    if(!current.reference)return reply(pending);
    const query=new URLSearchParams({input_QueryReference:current.reference,input_ServiceProviderCode:code,
      input_ThirdPartyConversationID:crypto.randomUUID().replaceAll("-","").toUpperCase(),input_Country:"LES"});
    const {ok,data}=await provider("queryTransactionStatus/?"+query,bearer);
    if(ok && data.output_ResponseCode==="INS-0" && String(data.output_ResponseTransactionStatus).trim().toLowerCase()==="completed" &&
      ["","0","false","no"].includes(String(data.output_Reversed??"").trim().toLowerCase()) &&
      (!data.output_OriginalTransactionID || data.output_OriginalTransactionID===current.reference)){
      await sb.rpc("ebuks_mpesa_settle",{ticket:current.id,reference:current.reference}).throwOnError();
      return reply({status:"paid"});
    }
    return reply(pending);
  }catch{return reply({status:"unknown"});}
});
