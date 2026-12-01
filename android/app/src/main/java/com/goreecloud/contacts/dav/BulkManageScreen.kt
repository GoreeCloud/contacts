package com.goreecloud.contacts.dav

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable internal fun BulkManageScreen(cards:List<Card>,busy:Boolean,onCancel:()->Unit,onApply:(List<Card>,String)->Unit){
    var selected by remember{mutableStateOf(emptySet<String>())}
    var action by remember{mutableStateOf("favorite")}
    var preview by remember{mutableStateOf(false)}
    val chosen=cards.filter{it.href in selected}
    Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Row(verticalAlignment=Alignment.CenterVertically){
            IconButton(enabled=!busy,onClick={if(preview)preview=false else onCancel()}){GcGlyph(R.drawable.gc_arrow_left,"Back")}
            Text(if(preview)"Review changes" else "Manage contacts",style=MaterialTheme.typography.titleLarge)
        }
        Text("Selected: ${chosen.size} of ${BulkManage.LIMIT} maximum")
        if(!preview){
            BulkManage.actions.forEach{(id,label)->Row(verticalAlignment=Alignment.CenterVertically){
                RadioButton(selected=action==id,onClick={action=id},enabled=!busy);Text(label)
            }}
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                TextButton(enabled=!busy,onClick={selected=cards.take(BulkManage.LIMIT).map{it.href}.toSet()}){Text("Select first 25")}
                TextButton(enabled=!busy,onClick={selected=emptySet()}){Text("Clear")}
            }
        }else{
            Text(BulkManage.actions.first{it.first==action}.second,style=MaterialTheme.typography.titleMedium)
            Text("All selected revisions will be checked before any write. Writes stop on the first failure; partial completion is possible. No contact is deleted.")
        }
        LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(4.dp)){
            items(if(preview)chosen else cards,key={it.href}){card->
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                    if(!preview)Checkbox(checked=card.href in selected,enabled=!busy&&(card.href in selected||selected.size<BulkManage.LIMIT),onCheckedChange={checked->selected=if(checked)selected+card.href else selected-card.href})
                    Text(card.name,Modifier.weight(1f).padding(8.dp))
                }
            }
        }
        Button(enabled=!busy&&chosen.isNotEmpty(),onClick={if(preview)onApply(chosen,action) else preview=true},modifier=Modifier.fillMaxWidth()){Text(if(preview)"Confirm changes" else "Review selection")}
        TextButton(enabled=!busy,onClick=onCancel,modifier=Modifier.fillMaxWidth()){Text("Cancel")}
    }
}
