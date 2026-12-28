export const ADOPTION_ROLES=["applicant","shelter"] as const;
export type AdoptionRole=typeof ADOPTION_ROLES[number];
export const ADOPTION_STATUSES=["submitted","reviewing","approved","declined","withdrawn"] as const;
export type AdoptionStatus=typeof ADOPTION_STATUSES[number];
export const adoptionStatusLabels:Record<AdoptionStatus,string>={submitted:"Inviata",reviewing:"In valutazione",approved:"Candidatura selezionata",declined:"Non accolta",withdrawn:"Ritirata"};
export function adoptionRole(value:unknown):AdoptionRole|null{return value==="applicant"||value==="shelter"?value:null;}
export function allowedAdoptionActions(role:AdoptionRole,status:AdoptionStatus):AdoptionStatus[]{
 if(role==="applicant")return ["submitted","reviewing","approved"].includes(status)?["withdrawn"]:[];
 if(status==="submitted")return ["reviewing","declined"];
 if(status==="reviewing")return ["approved","declined"];
 if(status==="approved")return ["declined"];
 return [];
}
export function normalizeAdoptionMessage(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const text=value.trim();
 return text.length>=2&&text.length<=1000?text:null;
}
// This is the confirmed entitlement rule, independent of subscription/payment execution.
export function associationAdoptionPremium(verifiedAssociation:boolean,completedTransferAt:string|null):boolean{
 return verifiedAssociation&&completedTransferAt===null;
}
