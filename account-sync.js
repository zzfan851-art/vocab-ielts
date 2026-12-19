export const storageKey=id=>"vocab-ielts-data-v2:"+(id?"user:"+id:"guest");

// Both inserts and updates return the winning row. A missing update means
// another writer advanced the version between SELECT and UPDATE.
export class MissingCloudState extends Error {}
export async function syncState(client,id,active,merge,canCreate=()=>true){
  let observed=false;
  for(let attempt=0;attempt<4&&active();attempt++){
    const {data:row,error}=await client.from("user_state").select("payload,updated_at").eq("user_id",id).maybeSingle();
    if(!active())return;
    if(error)throw error;
    if(!row&&(observed||!canCreate()))throw new MissingCloudState("Cloud row disappeared");
    if(row)observed=true;
    if(row&&(!row.payload||typeof row.payload!=="object"||Array.isArray(row.payload)||!Number.isFinite(Date.parse(row.updated_at))))throw Error("Invalid cloud state");
    const payload=merge(row?.payload);
    if(!active())return;
    const updated_at=new Date(Math.max(Date.now(),row?Date.parse(row.updated_at)+1:0)).toISOString();
    const table=client.from("user_state");
    const write=row
      ?table.update({payload,updated_at}).eq("user_id",id).eq("updated_at",row.updated_at)
      :table.insert({user_id:id,payload,updated_at});
    const result=await write.setHeader("x-vocab-base",row?.updated_at??"new").select("user_id").maybeSingle();
    if(!active())return;
    if(!row&&result.error?.code==="23505"){observed=true;continue;}
    if(result.error?.code==="40001")continue;
    if(result.error)throw result.error;
    if(result.data?.user_id===id)return payload;
  }
  if(active())throw Error("Concurrent changes, retry later");
}

export async function deleteState(client,id,active){
  if(!active())return;
  const {data:row,error}=await client.from("user_state").select("updated_at").eq("user_id",id).maybeSingle();
  if(!active())return;
  if(error)throw error;
  if(!row)return;
  if(!Number.isFinite(Date.parse(row.updated_at)))throw Error("云端版本异常");
  const result=await client.from("user_state").delete().setHeader("x-vocab-base",row.updated_at).eq("user_id",id)
    .eq("updated_at",row.updated_at).select("user_id").maybeSingle();
  if(!active())return;
  if(result.error)throw result.error;
  if(result.data?.user_id!==id)throw Error("云端记录已变更或无删除权限，请核对后重试");
}
