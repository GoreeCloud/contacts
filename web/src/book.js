// Which address book a contact is in, and the list on the screen. No DOM, no network, no storage.
import {directory} from "./directory.js";
import {groupsOf} from "./person.js";
export const bookOf=c=>c.href.slice(0,c.href.lastIndexOf("/")+1);
// A group stays inside one address book. The same person may be in two books under one identifier, so only the group's own book is looked at.
export function listing(cards,{scope="all",...how}={}){
 if(!scope.startsWith("g:"))return directory(cards,{scope,...how});
 const group=cards.find(c=>c.group&&"g:"+c.href===scope);
 return group?directory(cards.filter(c=>c===group||!c.group&&bookOf(c)===bookOf(group)),{scope,...how}):[];
}
export const groupsWith=(card,groups)=>groupsOf(card,groups.filter(g=>bookOf(g)===bookOf(card)));
