package com.goreecloud.contacts.dav

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable internal fun BulkManageScreen(cards:List<Card>,groups:List<Card>,busy:Boolean,onCancel:()->Unit,onApply:(List<Card>,String,Card?)->Unit){
    var selected by remember{mutableStateOf(emptySet<String>())}
    val actions=BulkManage.available(cards)+GroupMembership.actions(cards,groups)
    val targets=groups.filter(GroupMembership::eligibleGroup)
    var target by remember{mutableStateOf<Card?>(null)}
    var groupMenu by remember{mutableStateOf(false)}
    var actionMenu by remember{mutableStateOf(false)}
    var action by remember{mutableStateOf(actions.first().first)}
    val groupAction=action.startsWith("group-")
    val candidates=cards.filter{if(groupAction)ContactTransfer.eligible(it) else BulkManage.eligible(it,action)}
    var preview by remember{mutableStateOf(false)}
    val chosen=candidates.filter{it.href in selected}
    Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Row(verticalAlignment=Alignment.CenterVertically){
            IconButton(enabled=!busy,onClick={if(preview)preview=false else onCancel()}){GcGlyph(R.drawable.gc_arrow_left,"Back")}
            Text(if(preview)"Review changes" else "Manage contacts",style=MaterialTheme.typography.titleLarge)
        }
        Text("Selected: ${chosen.size} of ${BulkManage.LIMIT} maximum")
        if(!preview){
            Box{
                OutlinedButton(enabled=!busy,onClick={actionMenu=true},modifier=Modifier.fillMaxWidth()){Text(actions.first{it.first==action}.second)}
                DropdownMenu(expanded=actionMenu,onDismissRequest={actionMenu=false}){actions.forEach{(id,label)->DropdownMenuItem(text={Text(label)},onClick={action=id;selected=emptySet();target=null;actionMenu=false})}}
            }
            if(groupAction)Box{
                OutlinedButton(enabled=!busy,onClick={groupMenu=true},modifier=Modifier.fillMaxWidth()){Text(target?.name?:"Choose group")}
                DropdownMenu(expanded=groupMenu,onDismissRequest={groupMenu=false}){targets.forEach{g->DropdownMenuItem(text={Text(g.name)},onClick={target=g;groupMenu=false})}}
            }
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                TextButton(enabled=!busy,onClick={selected=candidates.take(BulkManage.LIMIT).map{it.href}.toSet()}){Text("Select first 25")}
                TextButton(enabled=!busy,onClick={selected=emptySet()}){Text("Clear")}
            }
        }else{
            Text(actions.first{it.first==action}.second,style=MaterialTheme.typography.titleMedium)
            if(groupAction)Text("Target group: "+target?.name+" · One conditional group update. Contact records are not changed.")
            if(action=="restore")Text("Restores each contact to its previous active or archived state.")
            Text("All selected revisions will be checked before any write. Writes stop on the first failure; partial completion is possible. No contact is deleted.")
        }
        LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(4.dp)){
            items(if(preview)chosen else candidates,key={it.href}){card->
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                    if(!preview)Checkbox(checked=card.href in selected,enabled=!busy&&(card.href in selected||selected.size<BulkManage.LIMIT),onCheckedChange={checked->selected=if(checked)selected+card.href else selected-card.href})
                    Text(card.name,Modifier.weight(1f).padding(8.dp))
                }
            }
        }
        Button(enabled=!busy&&chosen.isNotEmpty()&&(!groupAction||target!=null),onClick={if(preview)onApply(chosen,action,target) else preview=true},modifier=Modifier.fillMaxWidth()){Text(if(preview)"Confirm changes" else "Review selection")}
        TextButton(enabled=!busy,onClick=onCancel,modifier=Modifier.fillMaxWidth()){Text("Cancel")}
    }
}
