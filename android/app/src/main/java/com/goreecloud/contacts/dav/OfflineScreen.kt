package com.goreecloud.contacts.dav

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import java.text.DateFormat
import java.util.Date

/** No DAV client, mutation callbacks, external actions, or raw vCards. */
@Composable internal fun OfflineScreen(snapshot:OfflineSnapshot,onLock:()->Unit){
    var query by remember{mutableStateOf("")}
    val contacts=remember(snapshot,query){OfflineDirectory.search(snapshot,query)}
    Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
            Text("Offline directory",style=MaterialTheme.typography.titleLarge)
            TextButton(onClick=onLock){Text("Lock")}
        }
        Text("Read-only · Not synchronized",color=MaterialTheme.colorScheme.primary)
        Text(snapshot.account+" · "+snapshot.bookName,style=MaterialTheme.typography.titleSmall)
        Text("Saved "+DateFormat.getDateTimeInstance().format(Date(snapshot.capturedAt))+". Contacts may have changed.",style=MaterialTheme.typography.bodySmall)
        OutlinedTextField(query,{if(it.length<=256)query=it},label={Text("Search offline contacts")},singleLine=true,modifier=Modifier.fillMaxWidth())
        Text(contacts.size.toString()+" contacts",style=MaterialTheme.typography.labelLarge)
        LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(8.dp)){
            items(contacts){c->
                ElevatedCard(Modifier.fillMaxWidth()){
                    Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                        Text(c.name,style=MaterialTheme.typography.titleMedium)
                        if(c.organization.isNotBlank())Text(c.organization,style=MaterialTheme.typography.bodySmall)
                        c.phones.forEach{Text(it)}
                        c.emails.forEach{Text(it)}
                    }
                }
            }
        }
    }
}
