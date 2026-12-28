"use client";
import {useEffect,useState} from "react";
export type SavedAdoption={id:string;name:string};
const KEY="unimalia:adoption-saved:v1";
export function readSaved():SavedAdoption[]{try{const data:unknown=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(data)?data.filter((item):item is SavedAdoption=>typeof item?.id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(item.id)&&typeof item.name==="string").slice(0,100):[]}catch{return []}}
export function writeSaved(items:SavedAdoption[]){try{localStorage.setItem(KEY,JSON.stringify(items.slice(0,100)));return true}catch{return false}}
export function SaveAdoption({id,name}:SavedAdoption){
 const [saved,setSaved]=useState(false);const [message,setMessage]=useState("");
 useEffect(()=>{setSaved(readSaved().some(item=>item.id===id))},[id]);
 return <div><button type="button" aria-pressed={saved} className="rounded-full border border-[#30486f] bg-white px-5 py-3 text-sm font-semibold text-[#30486f]" onClick={()=>{const list=readSaved();const next=saved?list.filter(item=>item.id!==id):[{id,name},...list.filter(item=>item.id!==id)];if(writeSaved(next)){setSaved(!saved);setMessage(saved?"Rimosso dai preferiti.":"Salvato su questo dispositivo.")}else setMessage("Salvataggio non disponibile in questo browser.")}}>{saved?"Rimuovi dai preferiti":"Salva nei preferiti"}</button><p role="status" className="text-xs mt-1 text-[#5f708a]">{message}</p></div>
}
