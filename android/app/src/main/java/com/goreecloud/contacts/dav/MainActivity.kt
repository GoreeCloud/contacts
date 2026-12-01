package com.goreecloud.contacts.dav

import android.os.Bundle
import android.content.Context
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.Image
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.goreecloud.ui.material3.GoreeCloudExpressiveTheme
import com.goreecloud.ui.material3.GoreeAccent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity:ComponentActivity(){
 private fun setCaptureProtection(secure:Boolean){
    if(secure)window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
 }
 override fun onCreate(savedInstanceState:Bundle?){
    super.onCreate(savedInstanceState)
    // Protect the first frame, before composition or any credentials are entered.
    setCaptureProtection(true)
    val prefs=getSharedPreferences(CapturePrivacy.PREFERENCES,Context.MODE_PRIVATE)
    val initialBlock=try{prefs.getBoolean(CapturePrivacy.BLOCK_CAPTURE,CapturePrivacy.DEFAULT_BLOCK_CAPTURE)}catch(_:ClassCastException){true}
    setContent{GoreeCloudExpressiveTheme(accent=GoreeAccent.Lagoon){
       Contacts(initialBlock=initialBlock,onCaptureProtection=::setCaptureProtection,onPreferenceChanged={block->
           prefs.edit().putBoolean(CapturePrivacy.BLOCK_CAPTURE,block).apply()
       })
    }}
 }
}
@Composable private fun Contacts(initialBlock:Boolean,onCaptureProtection:(Boolean)->Unit,onPreferenceChanged:(Boolean)->Unit){
 var blockCapture by remember{mutableStateOf(initialBlock)}
 var privacyOpen by remember{mutableStateOf(false)}
 var client by remember{mutableStateOf<Dav?>(null)}
 SideEffect{onCaptureProtection(CapturePrivacy.shouldSecure(client!=null,blockCapture))}
 val captureDialogProperties=androidx.compose.ui.window.DialogProperties(
     securePolicy=if(CapturePrivacy.shouldSecure(client!=null,blockCapture))androidx.compose.ui.window.SecureFlagPolicy.SecureOn else androidx.compose.ui.window.SecureFlagPolicy.SecureOff
 )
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

 Surface(Modifier.fillMaxSize(),color=MaterialTheme.colorScheme.background){
 Column(Modifier.safeDrawingPadding().padding(16.dp).fillMaxSize(),verticalArrangement=Arrangement.spacedBy(10.dp)){
 Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
   Image(painterResource(R.drawable.contacts_icon),contentDescription=null,modifier=Modifier.size(52.dp))
   Column(Modifier.weight(1f)){
      Text("GOREECLOUD",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
      Text("Contacts",style=MaterialTheme.typography.headlineMedium)
      Text("Private address books · Radicale",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
   }
 }

 if(message.isNotEmpty())Surface(color=MaterialTheme.colorScheme.surfaceVariant,shape=RoundedCornerShape(16.dp),modifier=Modifier.fillMaxWidth()){Text(message,Modifier.padding(12.dp),color=MaterialTheme.colorScheme.onSurfaceVariant)}
 if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
 val c=client
 if(c==null){
   ElevatedCard(Modifier.fillMaxWidth().weight(1f),shape=RoundedCornerShape(28.dp)){
   Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
   Text("Your private directory",style=MaterialTheme.typography.headlineSmall)
   Text("Connect to your Radicale address books.",color=MaterialTheme.colorScheme.onSurfaceVariant)
   OutlinedTextField(user,{user=it},label={Text("Username")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
   OutlinedTextField(password,{password=it},label={Text("Password")},visualTransformation=PasswordVisualTransformation(),singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
   Text("Session only. No contacts permission, local contact upload, or persistent password storage.")
   Button(enabled=!busy&&user.isNotBlank()&&password.isNotBlank(),onClick={val u=user;val p=password;password="";task{val dav=Dav(u,p);val b=withContext(Dispatchers.IO){dav.books()};books=b;client=dav;load(dav,b.firstOrNull()?.href.orEmpty())}} ,modifier=Modifier.fillMaxWidth()){Text("Connect")}
   }
   }
 }else if(draft!=null){
   val data=draft!!
   Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
   Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
      ContactAvatar(data.name.ifBlank{"?"},Modifier.size(64.dp))
      Column(Modifier.weight(1f)){
         Text(if(data.group)if(old==null)"New group" else "Edit group" else if(old==null)"New contact" else "Edit contact",style=MaterialTheme.typography.titleLarge)
         Text(if(old==null)"Create in selected address book" else "Changes save to Radicale",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
      }
   }
   Text("Identity",style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
   OutlinedTextField(data.name,{draft=data.copy(name=it)},label={Text("Name")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
   if(data.group){
      Text("Group members")
      contacts.filter{it.uid.isNotEmpty()}.forEach{member->Row{Checkbox(checked=member.uid in data.members,onCheckedChange={yes->draft=data.copy(members=if(yes)data.members+member.uid else data.members-member.uid)},enabled=!busy);Text(member.name+(if(member.archived)" (archived)" else ""),Modifier.padding(top=12.dp))}}
   }else{
      Text("Contact information",style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
      OutlinedTextField(data.email.joinToString("\n"),{draft=data.copy(email=it.split("\n"))},label={Text("Email addresses (one per line)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.phone.joinToString("\n"),{draft=data.copy(phone=it.split("\n"))},label={Text("Phone numbers (one per line)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.org,{draft=data.copy(org=it)},label={Text("Organization")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      Text("Profile",style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
      OutlinedTextField(data.nickname,{draft=data.copy(nickname=it)},label={Text("Nickname")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.title,{draft=data.copy(title=it)},label={Text("Job title")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.websites.joinToString("\n"),{draft=data.copy(websites=it.split("\n"))},label={Text("Websites (one per line)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.birthday,{draft=data.copy(birthday=it)},label={Text("Birthday (YYYY-MM-DD)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      OutlinedTextField(data.anniversary,{draft=data.copy(anniversary=it)},label={Text("Anniversary (YYYY-MM-DD)")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
      Row{Checkbox(checked=data.favorite,onCheckedChange={draft=data.copy(favorite=it)},enabled=!busy);Text("Favorite contact",Modifier.padding(top=12.dp))}
      Row{Checkbox(checked=data.archived,onCheckedChange={draft=data.copy(archived=it)},enabled=!busy);Text("Archive contact",Modifier.padding(top=12.dp))}
      Text("Archived contacts stay in Radicale and can be restored from Archived contacts. Other CardDAV clients may still display them.",style=MaterialTheme.typography.bodySmall)
      Text("Postal addresses",style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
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
      Text("Relationships",style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
      Text("Names only; no automatic reciprocal links or access permissions.",style=MaterialTheme.typography.bodySmall)
      if(data.unsupportedRelationships>0)Text("${data.unsupportedRelationships} advanced imported relationships preserved.")
      data.relationships.forEachIndexed{i,r->
         HorizontalDivider()
         DetailTypePicker("Relationship type",r.type,Details.relationTypes,!busy){t->draft=data.copy(relationships=data.relationships.mapIndexed{j,v->if(j==i)v.copy(type=t) else v})}
         OutlinedTextField(r.name,{name->draft=data.copy(relationships=data.relationships.mapIndexed{j,v->if(j==i)v.copy(name=name) else v})},label={Text("Related person")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
         OutlinedButton(enabled=!busy,onClick={draft=data.copy(relationships=data.relationships.filterIndexed{j,_->j!=i})}){Text("Remove relationship")}
      }
      OutlinedButton(enabled=!busy&&data.relationships.size<40,onClick={draft=data.copy(relationships=data.relationships+Relationship())}){Text("Add relationship")}
      Text("Private notes",style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
      OutlinedTextField(data.note,{draft=data.copy(note=it)},label={Text("Notes")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
   }
   if(old!=null&&!data.group)OutlinedButton(enabled=!busy&&pendingExport==null,onClick={shareFields=ShareFields()}){Text("Prepare contact share")}
   if(old!=null)OutlinedButton(enabled=!busy,onClick={confirmDelete=true}){Text("Delete permanently")}
   }
   HorizontalDivider()
   Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)){
      Button(modifier=Modifier.weight(1f),enabled=!busy&&data.name.isNotBlank(),onClick={val prior=old;task{withContext(Dispatchers.IO){c.save(book,data,prior)};if(!data.group&&data.archived!=(prior?.archived?:false)){filter=if(data.archived)"archive" else "all";mode="any";query=""};draft=null;old=null;load(c,book)}}){Text("Save")}
      OutlinedButton(enabled=!busy,onClick={draft=null;old=null}){Text("Cancel")}
   }
 }else{
   var showActions by remember{mutableStateOf(false)}
   var expanded by remember{mutableStateOf(false)}
   Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
      Box(Modifier.weight(1f)){
         FilledTonalButton(enabled=!busy,onClick={expanded=true},modifier=Modifier.fillMaxWidth()){Text(books.find{it.href==book}?.name?:"Choose address book",maxLines=1,overflow=TextOverflow.Ellipsis)}
         DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}){
            books.forEach{b->DropdownMenuItem(text={Text(b.name)},onClick={expanded=false;filter="all";task{load(c,b.href)}})}
            DropdownMenuItem(text={Text("New address book")},onClick={expanded=false;newBook=true})
         }
      }
      Box{
         OutlinedButton(enabled=!busy&&!choosingImport,onClick={showActions=true}){Text("Actions")}
         DropdownMenu(expanded=showActions,onDismissRequest={showActions=false}){
            DropdownMenuItem(text={Text("New address book")},onClick={showActions=false;newBook=true})
            DropdownMenuItem(text={Text("New group")},enabled=book.isNotEmpty(),onClick={showActions=false;old=null;draft=Card(group=true)})
            DropdownMenuItem(text={Text("Refresh")},enabled=book.isNotEmpty(),onClick={showActions=false;task{load(c,book)}})
            DropdownMenuItem(text={Text("Import vCard")},enabled=book.isNotEmpty()&&pendingImport==null&&pendingBatch==null,onClick={showActions=false;importBook=book;choosingImport=true;try{importLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}})
            DropdownMenuItem(text={Text("Import multiple vCards")},enabled=book.isNotEmpty()&&pendingImport==null&&pendingBatch==null,onClick={showActions=false;importBook=book;choosingImport=true;try{bulkLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}})
            DropdownMenuItem(text={Text("Export address book")},enabled=book.isNotEmpty()&&pendingExport==null,onClick={showActions=false;task{
               val fresh=withContext(Dispatchers.IO){c.list(book)}
               pendingExport=withContext(Dispatchers.Default){BookExport.encode(fresh)}
               exportCount=fresh.size;exportConfirm=true
            }})
            HorizontalDivider()
            DropdownMenuItem(text={Text("Privacy settings")},onClick={showActions=false;privacyOpen=true})
            DropdownMenuItem(text={Text("Sign out")},onClick={onCaptureProtection(true);privacyOpen=false;showActions=false;pendingImport=null;pendingBatch=null;shareFields=null;mode="any";sort="name";pendingExport?.fill(0);pendingExport=null;exportConfirm=false;client=null;books=emptyList();entries=emptyList();book="";filter="all";query="";user="";message=""})
         }
      }
   }
   if(books.isEmpty()){
      ElevatedCard(Modifier.fillMaxWidth(),shape=RoundedCornerShape(24.dp)){Column(Modifier.padding(20.dp)){Text("No address books",style=MaterialTheme.typography.titleLarge);Text("Create one to begin.");Button(enabled=!busy,onClick={newBook=true}){Text("New address book")}}}
   }else {
      OutlinedTextField(query,{query=it},label={Text("Search directory")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy,shape=RoundedCornerShape(24.dp))
      Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){
         (listOf("all" to "All contacts","favorites" to "Favorites","archive" to "Archived","groups" to "Groups")+groups.map{("g:"+it.href) to it.name}).forEach{(id,label)->
            FilterChip(selected=filter==id,onClick={filter=id;mode="any"},label={Text(label,maxLines=1)},enabled=!busy)
         }
      }
      Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp),verticalAlignment=Alignment.CenterVertically){
         var showModes by remember{mutableStateOf(false)}
         val modes=listOf("any" to "All entries","phone" to "With phone","email" to "With email","duplicates" to "Possible duplicates ($duplicateCount)")
         Box{OutlinedButton(enabled=!busy&&filter!="groups",onClick={showModes=true}){Text(modes.first{it.first==mode}.second)};DropdownMenu(expanded=showModes,onDismissRequest={showModes=false}){modes.forEach{(id,name)->DropdownMenuItem(text={Text(name)},onClick={mode=id;showModes=false})}}}
         var showSort by remember{mutableStateOf(false)}
         val sorts=listOf("name" to "Name A–Z","reverse" to "Name Z–A","org" to "Organization")
         Box{OutlinedButton(enabled=!busy,onClick={showSort=true}){Text(sorts.first{it.first==sort}.second)};DropdownMenu(expanded=showSort,onDismissRequest={showSort=false}){sorts.forEach{(id,name)->DropdownMenuItem(text={Text(name)},onClick={sort=id;showSort=false})}}}
      }
      Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
         Column(Modifier.weight(1f)){
            Text(if(filter=="groups")"Groups" else "Directory",style=MaterialTheme.typography.titleLarge)
            Text("${shown.size} entries",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
         }
         Button(enabled=!busy,onClick={filter="all";mode="any";old=null;draft=Card()}){Text("+ New contact")}
      }
      if(mode=="duplicates"&&filter!="groups")Text("Possible matches only; no automatic merge.",style=MaterialTheme.typography.bodySmall)
      if(shown.isEmpty())Box(Modifier.weight(1f).fillMaxWidth(),contentAlignment=Alignment.Center){Text("No matching entries",color=MaterialTheme.colorScheme.onSurfaceVariant)}
      else LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(6.dp),contentPadding=PaddingValues(bottom=8.dp)){
         items(shown,key={it.href}){item->
            ElevatedCard(onClick={old=item;draft=item},enabled=!busy,modifier=Modifier.fillMaxWidth(),shape=RoundedCornerShape(20.dp)){
               Row(Modifier.fillMaxWidth().padding(12.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
                  ContactAvatar(item.name,Modifier.size(48.dp))
                  Column(Modifier.weight(1f)){
                     Text(item.name,style=MaterialTheme.typography.titleMedium,maxLines=1,overflow=TextOverflow.Ellipsis)
                     Text(if(item.group)"${item.members.size} members" else item.email.firstOrNull()?:item.phone.firstOrNull()?:item.org.ifBlank{"Contact"},style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant,maxLines=1,overflow=TextOverflow.Ellipsis)
                  }
                  if(item.favorite&&!item.group)Text("★",color=MaterialTheme.colorScheme.primary,style=MaterialTheme.typography.titleLarge)
               }
            }
         }
      }
   }
   if(newBook)AlertDialog(properties=captureDialogProperties,onDismissRequest={if(!busy)newBook=false},title={Text("Create address book")},text={OutlinedTextField(bookName,{bookName=it},label={Text("Name")})},confirmButton={Button(enabled=!busy&&bookName.isNotBlank(),onClick={task{val b=withContext(Dispatchers.IO){c.createBook(bookName)};books=withContext(Dispatchers.IO){c.books()};newBook=false;bookName="";filter="all";load(c,b)}}){Text("Create")}},dismissButton={TextButton(onClick={newBook=false},enabled=!busy){Text("Cancel")}})
 }
 if(privacyOpen&&c!=null){
    AlertDialog(properties=captureDialogProperties,onDismissRequest={privacyOpen=false},title={Text("GoreeShield privacy")},text={
       Column(verticalArrangement=Arrangement.spacedBy(12.dp)){
          Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
             Column(Modifier.weight(1f)){
                Text("Allow screenshots",style=MaterialTheme.typography.titleMedium)
                Text(if(blockCapture)"Screen capture blocked" else "Screenshots and screen recordings allowed",style=MaterialTheme.typography.bodySmall)
             }
             Switch(checked=!blockCapture,onCheckedChange={allow->
                val block=!allow
                // Apply immediately, then update Compose and save only the boolean.
                onCaptureProtection(CapturePrivacy.shouldSecure(client!=null,block))
                blockCapture=block
                onPreferenceChanged(block)
             },modifier=Modifier.semantics{contentDescription="Allow screenshots"})
          }
          Text("When allowed, captures may contain private contact details. Android or device policies can still restrict capture.",style=MaterialTheme.typography.bodySmall)
          Text("Sign-in is always protected. Your preference is saved on this device only.",style=MaterialTheme.typography.bodySmall)
       }
    },confirmButton={TextButton(onClick={privacyOpen=false}){Text("Done")}})
 }
 if(pendingBatch!=null&&c!=null){
    val (target,items,plan)=pendingBatch!!
    AlertDialog(properties=captureDialogProperties,onDismissRequest={if(!busy)pendingBatch=null},title={Text("Import contacts?")},text={Column(Modifier.verticalScroll(rememberScrollState())){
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
    AlertDialog(properties=captureDialogProperties,onDismissRequest={shareFields=null},title={Text("Share saved contact")},text={Column(Modifier.verticalScroll(rememberScrollState())){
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
    AlertDialog(properties=captureDialogProperties,onDismissRequest={if(!busy)pendingImport=null},title={Text("Import contact?")},text={Column(Modifier.verticalScroll(rememberScrollState())){Text("Address book: "+(books.find{it.href==target}?.name?:target));Text(card.name);Text(card.email.joinToString(", ").ifEmpty{"No email"});Text(card.phone.joinToString(", ").ifEmpty{"No phone"});Text("All supplied fields, including private notes and metadata, will be sent to Radicale. Existing UID matches are rejected; no overwrite.")}},confirmButton={Button(enabled=!busy&&target==book,onClick={task{withContext(Dispatchers.IO){c.importCard(target,card)};pendingImport=null;filter="all";mode="any";query="";load(c,target);message="Contact imported."}}){Text("Import contact")}},dismissButton={TextButton(enabled=!busy,onClick={pendingImport=null}){Text("Cancel")}})
 }
 if(exportConfirm)AlertDialog(properties=captureDialogProperties,onDismissRequest={exportConfirm=false;pendingExport?.fill(0);pendingExport=null},title={Text("Export address book?")},text={Text("Export "+exportCount+" vCards including groups and private fields. The file is unencrypted; choose a private destination.")},confirmButton={Button(onClick={exportConfirm=false;exportLauncher.launch("GoreeCloud-Contacts.vcf")}){Text("Choose destination")}},dismissButton={TextButton(onClick={exportConfirm=false;pendingExport?.fill(0);pendingExport=null}){Text("Cancel")}})
 if(confirmDelete&&old!=null&&c!=null)AlertDialog(properties=captureDialogProperties,onDismissRequest={confirmDelete=false},title={Text("Permanently delete?")},text={Text(if(old!!.group)"Delete this group, not its contacts." else "Remove this contact from Radicale. This cannot be undone here.")},confirmButton={Button(onClick={val prior=old!!;confirmDelete=false;task{withContext(Dispatchers.IO){c.remove(book,prior)};old=null;draft=null;load(c,book)}}){Text("Delete")}},dismissButton={TextButton(onClick={confirmDelete=false}){Text("Cancel")}})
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

@Composable private fun ContactAvatar(name:String,modifier:Modifier=Modifier){
 Surface(modifier,shape=CircleShape,color=MaterialTheme.colorScheme.primaryContainer,contentColor=MaterialTheme.colorScheme.onPrimaryContainer){
   Box(contentAlignment=Alignment.Center){Text(name.trim().split(Regex("\\s+")).take(2).joinToString(""){it.take(1).uppercase()}.ifBlank{"?"},style=MaterialTheme.typography.titleMedium)}
 }
}
