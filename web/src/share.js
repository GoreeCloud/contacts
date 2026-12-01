import {makeCard} from './cards.js';
export const shareDefaults={email:false,phone:false,org:false};
export function shareCard(card,fields){
 if(!card||card.group||!card.name?.trim())throw Error("Unsupported contact for sharing.");
 // Generate a fresh UID and a strictly allowlisted card. Never forward raw private metadata.
 return makeCard({name:card.name,email:fields.email?card.email:[],phone:fields.phone?card.phone:[],org:fields.org?card.org:"",note:"",group:false},null);
}
