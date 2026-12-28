"use client";
import {supabase} from "@/lib/supabaseClient";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{outcome:string}> };
const Context = createContext<{installed:boolean; prompt:InstallEvent|null; clear:()=>void}>({installed:false,prompt:null,clear:()=>{}});
export function useInstallApp(){return useContext(Context);}
export default function InstallAppProvider({children}:{children:ReactNode}){
 const [prompt,setPrompt]=useState<InstallEvent|null>(null);
 const [installed,setInstalled]=useState(false);
 useEffect(()=>{
   const media=window.matchMedia("(display-mode: standalone)");
   const check=()=>setInstalled(media.matches || (navigator as Navigator & {standalone?:boolean}).standalone===true);
   const capture=(event:Event)=>{event.preventDefault();setPrompt(event as InstallEvent)};
   const done=()=>{setInstalled(true);setPrompt(null)};
   check();media.addEventListener("change",check);
   window.addEventListener("beforeinstallprompt",capture);window.addEventListener("appinstalled",done);
   if ("serviceWorker" in navigator && window.isSecureContext) void navigator.serviceWorker.register("/unimalia-sw.js",{scope:"/"}).catch(()=>{});
   const {data:authListener}=supabase.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT"&&"serviceWorker" in navigator)void navigator.serviceWorker.getRegistration("/").then(r=>r?.pushManager.getSubscription()).then(s=>s?.unsubscribe()).catch(()=>{});});
   return ()=>{authListener.subscription.unsubscribe();media.removeEventListener("change",check);window.removeEventListener("beforeinstallprompt",capture);window.removeEventListener("appinstalled",done)};
 },[]);
 return <Context.Provider value={{installed,prompt,clear:()=>setPrompt(null)}}>{children}</Context.Provider>;
}
