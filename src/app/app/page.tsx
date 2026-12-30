import type {Metadata} from "next";
import { InstallGuide } from "./install-guide";
export const metadata:Metadata={title:"Installa UNIMALIA sul telefono",description:"Aggiungi UNIMALIA alla schermata Home di iPhone o Android e accedi come a un’app.",alternates:{canonical:"/app"}};
export default function AppPage(){return <InstallGuide/>}
