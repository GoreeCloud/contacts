package com.goreecloud.contacts.dav

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.goreecloud.ui.material3.GoreeCloudExpressiveTheme
import com.goreecloud.ui.material3.GoreeAccent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity:ComponentActivity(){
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);setContent{GoreeCloudExpressiveTheme(accent=GoreeAccent.Lagoon){Contacts()}}}
}
@Composable private fun Contacts(){
 var client by remember{mutableStateOf<Dav?>(null)}
 var user by remember{mutableStateOf("")};var password by remember{mutableStateOf("")}
 var books by remember{mutableStateOf(emptyList<Book>())};var book by remember{mutableStateOf("")}
 var entries by remember{mutableStateOf(emptyList<Card>())};var query by remember{mutableStateOf("")};var filter by remember{mutableStateOf("all")}
 var mode by remember{mutableStateOf("any")};var sort by remember{mutableStateOf("name")}
 var pendingBatch by remember{mutableStateOf<Triple<String,List<Card>,BatchPlan>?>(null)}
 var shareFields by remember{mutableStateOf<ShareFields?>(null)}
 var shareExport by remember{mutableStateOf(false)}
 var pendingImport by remember{mutableStateOf<Pair<String,Card>?>(null)}
 var choosingImport by remember{mutableStateOf(false)}
 var importBook by remember{mutableStateOf("")}
 var old by remember{mutableStateOf<Card?>(null)};var draft by remember{mutableStateOf<Card?>(null)}
 var bookName by remember{mutableStateOf("")};var newBook by remember{mutableStateOf(false)}
 var confirmDelete by remember{mutableStateOf(false)};var message by remember{mutableStateOf("")};var busy by remember{mutableStateOf(false)}
 val scope=rememberCoroutineScope()
 fun task(block:suspend ()->Unit){if(busy)return;busy=true;message="";scope.launch{try{block()}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(e:Exception){message=e.message?.takeIf{it.startsWith("CardDAV")||it.startsWith("Sign-in")||it.startsWith("Contact changed")||it.startsWith("Enter ")||it.startsWith("Unsupported")||it.startsWith("This vCard UID")}?:"Request failed. Refresh before retrying."}finally{busy=false}}}
 suspend fun load(c:Dav,b:String){entries=emptyList();book=b;if(b.isNotEmpty())entries=withContext(Dispatchers.IO){c.list(b)}}
 val context=LocalContext.current
 var pendingExport by remember{mutableStateOf<ByteArray?>(null)}
 var exportCount by remember{mutableStateOf(0)}
 var exportConfirm by remember{mutableStateOf(false)}
 val exportLauncher=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/vcard")){uri->
    val bytes=pendingExport;val individual=shareExport;pendingExport=null;shareExport=false
    if(uri!=null&&bytes!=null)task{
      try{withContext(Dispatchers.IO){requireNotNull(context.contentResolver.openOutputStream(uri,"w")).use{it.write(bytes)}};message=if(individual)"Selected contact fields exported. Keep the file private." else "Address book exported. Keep the file private."}
      finally{bytes.fill(0)}
    }else{bytes?.fill(0)}
 }
 val importLauncher=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){uri->
    choosingImport=false
    val target=importBook;importBook=""
    if(uri!=null&&client!=null&&target==book&&!busy)task{
      val card=withContext(Dispatchers.IO){requireNotNull(context.contentResolver.openInputStream(uri)).use{CardImport.parse(CardImport.readBounded(it))}}
      pendingImport=target to card
    }
 }
 val bulkLauncher=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){uri->
    choosingImport=false
    val target=importBook;importBook=""
    val current=client
    if(uri!=null&&current!=null&&target==book&&!busy)task{
      val items=withContext(Dispatchers.IO){requireNotNull(context.contentResolver.openInputStream(uri)).use{BulkImport.parse(BulkImport.readBounded(it))}}
      val fresh=withContext(Dispatchers.IO){current.list(target)}
      pendingBatch=Triple(target,items,BulkImport.plan(items,fresh))
    }
 }
 val contacts=entries.filter{!it.group};val groups=entries.filter{it.group}
 val shown=remember(entries,query,filter,mode,sort){Directory.select(entries,query,filter,mode,sort)}
 val duplicateCount=remember(entries){Directory.duplicates(entries).size}

 Surface(Modifier.fillMaxSize()){
 Column(Modifier.safeDrawingPadding().padding(16.dp).fillMaxSize(),verticalArrangement=Arrangement.spacedBy(10.dp)){
 Text("GoreeCloud Contacts",style=MaterialTheme.typography.headlineMedium)
 Text("Private address books · Radicale",style=MaterialTheme.typography.bodyMedium)
 if(message.isNotEmpty())Text(message,color=MaterialTheme.colorScheme.error)
 if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
 val c=client
 if(c==null){
   OutlinedTextField(user,{user=it},label={Text("Username")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
   OutlinedTextField(password,{password=it},label={Text("Password")},visualTransformation=PasswordVisualTransformation(),singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
   Text("Session only. No contacts permission, local contact upload, or persistent password storage.")
   Button(enabled=!busy&&user.isNotBlank()&&password.isNotBlank(),onClick={val u=user;val p=password;password="";task{val dav=Dav(u,p);val b=withContext(Dispatchers.IO){dav.books()};books=b;client=dav;load(dav,b.firstOrNull()?.href.orEmpty())}}){Text("Connect")}
 }else if(draft!=null){
   val data=draft!!
   Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
   Text(if(data.group)"Edit group" else "Edit contact",style=MaterialTheme.typography.titleLarge)
   OutlinedTextField(data.name,{draft=data.copy(name=it)},label={Text("Name")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
   if(data.group){
      Text("Group members")
      contacts.filter{it.uid.isNotEmpty()}.forEach{member->Row{Checkbox(checked=member.uid in data.members,onCheckedChange={yes->draft=data.copy(members=if(yes)data.members+member.uid else data.members-member.uid)},enabled=!busy);Text(member.name+(if(member.archived)" (archived)" else ""),Modifier.padding(top=12.dp))}}
   }else{
      OutlinedTextField(data.email.joinToString("\n"),{draft=data.copy(email=it.split("\n"))},label={Text("Email addresses (one per line)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.phone.joinToString("\n"),{draft=data.copy(phone=it.split("\n"))},label={Text("Phone numbers (one per line)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.org,{draft=data.copy(org=it)},label={Text("Organization")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.nickname,{draft=data.copy(nickname=it)},label={Text("Nickname")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.title,{draft=data.copy(title=it)},label={Text("Job title")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.websites.joinToString("\n"),{draft=data.copy(websites=it.split("\n"))},label={Text("Websites (one per line)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.birthday,{draft=data.copy(birthday=it)},label={Text("Birthday (YYYY-MM-DD)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.anniversary,{draft=data.copy(anniversary=it)},label={Text("Anniversary (YYYY-MM-DD)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      Row{Checkbox(checked=data.favorite,onCheckedChange={draft=data.copy(favorite=it)},enabled=!busy);Text("Favorite contact",Modifier.padding(top=12.dp))}
      Row{Checkbox(checked=data.archived,onCheckedChange={draft=data.copy(archived=it)},enabled=!busy);Text("Archive contact",Modifier.padding(top=12.dp))}
      Text("Archived contacts stay in Radicale and can be restored from Archived contacts. Other CardDAV clients may still display them.",style=MaterialTheme.typography.bodySmall)
      Text("Postal addresses",style=MaterialTheme.typography.titleMedium)
      if(data.unsupportedAddresses>0)Text("${data.unsupportedAddresses} advanced imported addresses preserved but not editable here.")
      data.addresses.forEachIndexed{i,a->
         HorizontalDivider()
         Text("Address ${i+1}")
         DetailTypePicker("Address type",a.type,Details.addressTypes,!busy){t->draft=data.copy(addresses=data.addresses.mapIndexed{j,v->if(j==i)v.copy(type=t) else v})}
         Details.addressLabels.forEachIndexed{j,label->
            OutlinedTextField(a.parts[j],{value->draft=data.copy(addresses=data.addresses.mapIndexed{k,v->if(k==i)v.copy(parts=v.parts.mapIndexed{n,part->if(n==j)value else part}) else v})},label={Text(label)},modifier=Modifier.fillMaxWidth(),enabled=!busy)
         }
         OutlinedButton(enabled=!busy,onClick={draft=data.copy(addresses=data.addresses.filterIndexed{j,_->j!=i})}){Text("Remove address")}
      }
      OutlinedButton(enabled=!busy&&data.addresses.size<40,onClick={draft=data.copy(addresses=data.addresses+PostalAddress())}){Text("Add address")}
      Text("Relationships",style=MaterialTheme.typography.titleMedium)
      Text("Names only; no automatic reciprocal links or access permissions.",style=MaterialTheme.typography.bodySmall)
      if(data.unsupportedRelationships>0)Text("${data.unsupportedRelationships} advanced imported relationships preserved.")
      data.relationships.forEachIndexed{i,r->
         HorizontalDivider()
         DetailTypePicker("Relationship type",r.type,Details.relationTypes,!busy){t->draft=data.copy(relationships=data.relationships.mapIndexed{j,v->if(j==i)v.copy(type=t) else v})}
         OutlinedTextField(r.name,{name->draft=data.copy(relationships=data.relationships.mapIndexed{j,v->if(j==i)v.copy(name=name) else v})},label={Text("Related person")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
         OutlinedButton(enabled=!busy,onClick={draft=data.copy(relationships=data.relationships.filterIndexed{j,_->j!=i})}){Text("Remove relationship")}
      }
      OutlinedButton(enabled=!busy&&data.relationships.size<40,onClick={draft=data.copy(relationships=data.relationships+Relationship())}){Text("Add relationship")}
      OutlinedTextField(data.note,{draft=data.copy(note=it)},label={Text("Notes")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
   }
   Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
      Button(enabled=!busy&&data.name.isNotBlank(),onClick={val prior=old;task{withContext(Dispatchers.IO){c.save(book,data,prior)};if(!data.group&&data.archived!=(prior?.archived?:false)){filter=if(data.archived)"archive" else "all";mode="any";query=""};draft=null;old=null;load(c,book)}}){Text("Save")}
      OutlinedButton(enabled=!busy,onClick={draft=null;old=null}){Text("Cancel")}
   }
   if(old!=null&&!data.group)OutlinedButton(enabled=!busy&&pendingExport==null,onClick={shareFields=ShareFields()}){Text("Prepare contact share")}
   if(old!=null)OutlinedButton(enabled=!busy,onClick={confirmDelete=true}){Text("Delete permanently")}
   }
 }else{
   Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
      OutlinedButton(enabled=!busy&&!choosingImport,onClick={pendingImport=null;pendingBatch=null;shareFields=null;mode="any";sort="name";pendingExport?.fill(0);pendingExport=null;exportConfirm=false;client=null;books=emptyList();entries=emptyList();book="";filter="all";query="";user="";message=""}){Text("Sign out")}
      OutlinedButton(enabled=!busy,onClick={newBook=true}){Text("New address book")}
   }
   if(books.isEmpty())Text("No address books. Create one to begin.")
   else {
      var expanded by remember{mutableStateOf(false)}
      Box{OutlinedButton(enabled=!busy,onClick={expanded=true}){Text(books.find{it.href==book}?.name?:"Choose address book")};DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}){books.forEach{b->DropdownMenuItem(text={Text(b.name)},onClick={expanded=false;filter="all";task{load(c,b.href)}})}}}
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
         Button(enabled=!busy,onClick={filter="all";mode="any";old=null;draft=Card()}){Text("New contact")}
         OutlinedButton(enabled=!busy,onClick={old=null;draft=Card(group=true)}){Text("New group")}
      }
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
         var showFilters by remember{mutableStateOf(false)}
         Box{OutlinedButton(enabled=!busy,onClick={showFilters=true}){Text(if(filter=="all")"All contacts" else if(filter=="groups")"Groups" else if(filter=="favorites")"Favorites" else if(filter=="archive")"Archived contacts" else groups.find{"g:"+it.href==filter}?.name?:"Group")};DropdownMenu(expanded=showFilters,onDismissRequest={showFilters=false}){(listOf("all" to "All contacts","favorites" to "Favorites","archive" to "Archived contacts","groups" to "Groups")+groups.map{("g:"+it.href) to it.name}).forEach{(id,name)->DropdownMenuItem(text={Text(name)},onClick={filter=id;mode="any";showFilters=false})}}}
         OutlinedButton(enabled=!busy,onClick={task{load(c,book)}}){Text("Refresh")}
      }
      OutlinedButton(enabled=!busy&&book.isNotEmpty()&&pendingExport==null,onClick={task{
          val fresh=withContext(Dispatchers.IO){c.list(book)}
          pendingExport=withContext(Dispatchers.Default){BookExport.encode(fresh)}
          exportCount=fresh.size;exportConfirm=true
      }}){Text("Export address book")}
      Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){
         var showModes by remember{mutableStateOf(false)}
         val modes=listOf("any" to "All entries","phone" to "With phone","email" to "With email","duplicates" to "Possible duplicates ($duplicateCount)")
         Box{OutlinedButton(enabled=!busy&&filter!="groups",onClick={showModes=true}){Text(modes.first{it.first==mode}.second)};DropdownMenu(expanded=showModes,onDismissRequest={showModes=false}){modes.forEach{(id,name)->DropdownMenuItem(text={Text(name)},onClick={mode=id;showModes=false})}}}
         var showSort by remember{mutableStateOf(false)}
         val sorts=listOf("name" to "Name A–Z","reverse" to "Name Z–A","org" to "Organization")
         Box{OutlinedButton(enabled=!busy,onClick={showSort=true}){Text(sorts.first{it.first==sort}.second)};DropdownMenu(expanded=showSort,onDismissRequest={showSort=false}){sorts.forEach{(id,name)->DropdownMenuItem(text={Text(name)},onClick={sort=id;showSort=false})}}}
         OutlinedButton(enabled=!busy&&!choosingImport&&pendingImport==null&&book.isNotEmpty(),onClick={importBook=book;choosingImport=true;try{importLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}}){Text("Import vCard")}
      }
      OutlinedButton(enabled=!busy&&!choosingImport&&pendingImport==null&&pendingBatch==null&&book.isNotEmpty(),onClick={importBook=book;choosingImport=true;try{bulkLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}}){Text("Import multiple vCards")}
      if(mode=="duplicates"&&filter!="groups")Text("Possible matches only; no automatic merge.",style=MaterialTheme.typography.bodySmall)
      OutlinedTextField(query,{query=it},label={Text("Search directory")},singleLine=true,modifier=Modifier.fillMaxWidth())
      Text("${shown.size} entries")
      LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(4.dp)){items(shown,key={it.href}){item->OutlinedButton(enabled=!busy,onClick={old=item;draft=item},modifier=Modifier.fillMaxWidth()){Column(Modifier.weight(1f)){Text(item.name+(if(item.favorite&&!item.group)" ★" else ""));Text(if(item.group)"${item.members.size} members" else item.email.firstOrNull()?:item.phone.firstOrNull()?:item.org)}}}}
   }
   if(newBook)AlertDialog(onDismissRequest={if(!busy)newBook=false},title={Text("Create address book")},text={OutlinedTextField(bookName,{bookName=it},label={Text("Name")})},confirmButton={Button(enabled=!busy&&bookName.isNotBlank(),onClick={task{val b=withContext(Dispatchers.IO){c.createBook(bookName)};books=withContext(Dispatchers.IO){c.books()};newBook=false;bookName="";filter="all";load(c,b)}}){Text("Create")}},dismissButton={TextButton(onClick={newBook=false},enabled=!busy){Text("Cancel")}})
 }
 if(pendingBatch!=null&&c!=null){
    val (target,items,plan)=pendingBatch!!
    AlertDialog(onDismissRequest={if(!busy)pendingBatch=null},title={Text("Import contacts?")},text={Column(Modifier.verticalScroll(rememberScrollState())){
       Text("Address book: "+(books.find{it.href==target}?.name?:target))
       Text("${items.size} contacts · ${plan.ready.size} new · ${plan.skipped.size} existing UID matches")
       val skipped=plan.skipped.map{it.uid}.toSet()
       items.forEach{Text(it.name+" — "+if(it.uid in skipped)"Skip existing" else "Add")}
       Text("All fields including private metadata go to Radicale. No overwrite. Individual cards only. Stops on first failure and may partially complete. Refresh before retrying.")
    }},confirmButton={Button(enabled=!busy&&target==book,onClick={task{
       pendingBatch=null
       val result=withContext(Dispatchers.IO){c.importBatch(target,items)}
       filter="all";mode="any";query=""
       try{load(c,target);message=result.summary()}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(e:Exception){message=result.summary()+" Directory refresh failed; refresh manually."}
    }}){Text("Confirm bulk import")}},dismissButton={TextButton(enabled=!busy,onClick={pendingBatch=null}){Text("Cancel")}})
 }
 if(shareFields!=null&&old!=null&&!old!!.group&&c!=null){
    val fields=shareFields!!;val saved=old!!
    AlertDialog(onDismissRequest={shareFields=null},title={Text("Share saved contact")},text={Column(Modifier.verticalScroll(rememberScrollState())){
       Text("Always includes saved name: "+saved.name+". Select additional fields. Notes, addresses, dates, original UID, group membership and other metadata are excluded. Unencrypted vCard; choose a trusted recipient.")
       Row{Checkbox(checked=fields.email,onCheckedChange={shareFields=fields.copy(email=it)});Text("Include email addresses",Modifier.padding(top=12.dp))}
       Row{Checkbox(checked=fields.phone,onCheckedChange={shareFields=fields.copy(phone=it)});Text("Include phone numbers",Modifier.padding(top=12.dp))}
       Row{Checkbox(checked=fields.org,onCheckedChange={shareFields=fields.copy(org=it)});Text("Include organization",Modifier.padding(top=12.dp))}
    }},confirmButton={Button(enabled=!busy&&pendingExport==null,onClick={try{
       pendingExport=ContactShare.encode(saved,fields);shareExport=true;shareFields=null;exportLauncher.launch("GoreeCloud-Contact.vcf")
    }catch(e:Exception){pendingExport?.fill(0);pendingExport=null;shareExport=false;shareFields=null;message="Unable to prepare contact share."}}){Text("Choose destination")}},dismissButton={TextButton(onClick={shareFields=null}){Text("Cancel")}})
 }
 if(pendingImport!=null&&c!=null){
    val (target,card)=pendingImport!!
    AlertDialog(onDismissRequest={if(!busy)pendingImport=null},title={Text("Import contact?")},text={Column(Modifier.verticalScroll(rememberScrollState())){Text("Address book: "+(books.find{it.href==target}?.name?:target));Text(card.name);Text(card.email.joinToString(", ").ifEmpty{"No email"});Text(card.phone.joinToString(", ").ifEmpty{"No phone"});Text("All supplied fields, including private notes and metadata, will be sent to Radicale. Existing UID matches are rejected; no overwrite.")}},confirmButton={Button(enabled=!busy&&target==book,onClick={task{withContext(Dispatchers.IO){c.importCard(target,card)};pendingImport=null;filter="all";mode="any";query="";load(c,target);message="Contact imported."}}){Text("Import contact")}},dismissButton={TextButton(enabled=!busy,onClick={pendingImport=null}){Text("Cancel")}})
 }
 if(exportConfirm)AlertDialog(onDismissRequest={exportConfirm=false;pendingExport?.fill(0);pendingExport=null},title={Text("Export address book?")},text={Text("Export "+exportCount+" vCards including groups and private fields. The file is unencrypted; choose a private destination.")},confirmButton={Button(onClick={exportConfirm=false;exportLauncher.launch("GoreeCloud-Contacts.vcf")}){Text("Choose destination")}},dismissButton={TextButton(onClick={exportConfirm=false;pendingExport?.fill(0);pendingExport=null}){Text("Cancel")}})
 if(confirmDelete&&old!=null&&c!=null)AlertDialog(onDismissRequest={confirmDelete=false},title={Text("Permanently delete?")},text={Text(if(old!!.group)"Delete this group, not its contacts." else "Remove this contact from Radicale. This cannot be undone here.")},confirmButton={Button(onClick={val prior=old!!;confirmDelete=false;task{withContext(Dispatchers.IO){c.remove(book,prior)};old=null;draft=null;load(c,book)}}){Text("Delete")}},dismissButton={TextButton(onClick={confirmDelete=false}){Text("Cancel")}})
 }
 }
}

@Composable private fun DetailTypePicker(label:String,value:String,options:List<String>,enabled:Boolean,onSelect:(String)->Unit){
 var expanded by remember{mutableStateOf(false)}
 Text(label,style=MaterialTheme.typography.labelMedium)
 Box{
    OutlinedButton(enabled=enabled,onClick={expanded=true}){Text(value.ifEmpty{"Other"})}
    DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}){options.forEach{option->DropdownMenuItem(text={Text(option.ifEmpty{"Other"})},onClick={expanded=false;onSelect(option)})}}
 }
}
