// One short line of state with a symbol, and sometimes one thing to do about it.
import React from "react";
import {Icon} from "./ui.jsx";
export function Strip({icon,title,text,tone,children,quiet=false}){
 return <div className={"strip"+(tone?" "+tone:"")+(quiet?" still":"")}><Icon name={icon}/><div><strong>{title}</strong>{text&&<p>{text}</p>}</div>{children}</div>;
}
