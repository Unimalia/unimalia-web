import type {Metadata} from "next";
import {PushSettings} from "./push-settings";
export const metadata:Metadata={title:"Notifiche UNIMALIA",robots:{index:false,follow:true}};
export default function Page(){return <PushSettings/>}
