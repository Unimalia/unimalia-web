import type {Metadata} from "next";
import {AdopterSpace} from "./space";
export const metadata:Metadata={title:"Area adottanti",robots:{index:false,follow:true}};
export default function Page(){return <AdopterSpace/>}
