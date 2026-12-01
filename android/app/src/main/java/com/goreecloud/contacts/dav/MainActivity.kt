package com.goreecloud.contacts.dav

import android.os.Bundle
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import com.goreecloud.ui.material3.GoreeDestination
import com.goreecloud.ui.material3.GoreeFloatingNavigationBar
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.clickable
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.result.PickVisualMediaRequest
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.Image
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.goreecloud.ui.material3.GoreeCloudExpressiveTheme
import com.goreecloud.ui.material3.GoreeAccent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity:ComponentActivity(){
 private var foreground by mutableStateOf(false)
 private var foregroundGeneration by mutableStateOf(0L)
 override fun onResume(){super.onResume();foreground=true}
 override fun onPause(){foreground=false;foregroundGeneration++;super.onPause()}
 private fun setCaptureProtection(secure:Boolean){
    if(secure)window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
 }
 override fun onCreate(savedInstanceState:Bundle?){
    super.onCreate(savedInstanceState)
    // Protect the first frame, before composition or any credentials are entered.
    setCaptureProtection(true)
    enableEdgeToEdge()
    val prefs=getSharedPreferences(CapturePrivacy.PREFERENCES,Context.MODE_PRIVATE)
    val initialBlock=try{prefs.getBoolean(CapturePrivacy.BLOCK_CAPTURE,CapturePrivacy.DEFAULT_BLOCK_CAPTURE)}catch(_:ClassCastException){true}
    val uiPrefs=getSharedPreferences("contacts_ui",Context.MODE_PRIVATE)
    val initial=try{ContactSettings(ContactSettings.theme(uiPrefs.getString("theme","system")?:"system"),ContactSettings.sort(uiPrefs.getString("sort","name")?:"name"),uiPrefs.getBoolean("show_photos",true),uiPrefs.getBoolean("show_secondary",true),uiPrefs.getBoolean("compact_directory",false))}catch(_:ClassCastException){ContactSettings()}
    setContent{
       var settings by remember{mutableStateOf(initial)}
       GoreeCloudExpressiveTheme(accent=GoreeAccent.Lagoon,darkTheme=ContactSettings.dark(settings.theme,isSystemInDarkTheme())){
       ContactPreferences.Provide(settings){
       val light=MaterialTheme.colorScheme.background.luminance()>0.5f
       SideEffect{
           WindowCompat.getInsetsController(window,window.decorView).apply{
               isAppearanceLightStatusBars=light
               isAppearanceLightNavigationBars=light
           }
       }
       Contacts(foreground=foreground,foregroundNow={foreground},foregroundGeneration=foregroundGeneration,generationNow={foregroundGeneration},settings=settings,onSettings={next->
           settings=next
           uiPrefs.edit().putString("theme",next.theme).putString("sort",next.sort).putBoolean("show_photos",next.showPhotos).putBoolean("show_secondary",next.showSecondary).putBoolean("compact_directory",next.compactDirectory).apply()
       },initialBlock=initialBlock,onCaptureProtection=::setCaptureProtection,onPreferenceChanged={block->
           prefs.edit().putBoolean(CapturePrivacy.BLOCK_CAPTURE,block).apply()
       })
    }}}
 }
}
@Composable private fun Contacts(foreground:Boolean,foregroundNow:()->Boolean,foregroundGeneration:Long,generationNow:()->Long,settings:ContactSettings,onSettings:(ContactSettings)->Unit,initialBlock:Boolean,onCaptureProtection:(Boolean)->Unit,onPreferenceChanged:(Boolean)->Unit){
 var blockCapture by remember{mutableStateOf(initialBlock)}
 var settingsOpen by remember{mutableStateOf(false)}
 var autoRefresh by remember{mutableStateOf(false)}
 var manageCards by remember{mutableStateOf<List<Card>?>(null)}
 var showActions by remember{mutableStateOf(false)}
 var expanded by remember{mutableStateOf(false)}
 var showOptions by remember{mutableStateOf(false)}
 var jumpOpen by remember{mutableStateOf(false)}
 var client by remember{mutableStateOf<Dav?>(null)}
 SideEffect{onCaptureProtection(CapturePrivacy.shouldSecure(client!=null,blockCapture))}
 val captureDialogProperties=androidx.compose.ui.window.DialogProperties(
     securePolicy=if(CapturePrivacy.shouldSecure(client!=null,blockCapture))androidx.compose.ui.window.SecureFlagPolicy.SecureOn else androidx.compose.ui.window.SecureFlagPolicy.SecureOff
 )
 var user by remember{mutableStateOf("")};var password by remember{mutableStateOf("")}
 var books by remember{mutableStateOf(emptyList<Book>())};var book by remember{mutableStateOf("")}
 var directoryLoaded by remember{mutableStateOf(false)}
 var directoryRead by remember{mutableStateOf(DirectoryRead())}
 var entries by remember{mutableStateOf(emptyList<Card>())};var query by remember{mutableStateOf("")};var filter by remember{mutableStateOf("all")}
 var mode by remember{mutableStateOf("any")};var sort by remember{mutableStateOf(settings.sort)}
 var pendingBatch by remember{mutableStateOf<Triple<String,List<Card>,BatchPlan>?>(null)}
 var shareFields by remember{mutableStateOf<ShareFields?>(null)}
 var shareExport by remember{mutableStateOf(false)}
 var pendingImport by remember{mutableStateOf<Pair<String,Card>?>(null)}
 var choosingImport by remember{mutableStateOf(false)}
 var importBook by remember{mutableStateOf("")}
 var old by remember{mutableStateOf<Card?>(null)};var draft by remember{mutableStateOf<Card?>(null)}
 var bookName by remember{mutableStateOf("")};var newBook by remember{mutableStateOf(false)}
 var discardEdit by remember{mutableStateOf(false)}
 var editConflict by remember{mutableStateOf(false)}
 var latestConflict by remember{mutableStateOf<Card?>(null)}
 var conflictRead by remember{mutableStateOf(false)}
 var transferMode by remember{mutableStateOf<String?>(null)}
 var transferTarget by remember{mutableStateOf<Card?>(null)}
 var transferBook by remember{mutableStateOf("")}
 var confirmDelete by remember{mutableStateOf(false)};var message by remember{mutableStateOf("")};var busy by remember{mutableStateOf(false)}
 val scope=rememberCoroutineScope()
 fun task(block:suspend ()->Unit){if(busy)return;busy=true;message="";scope.launch{try{block()}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(e:Exception){message=e.message?.takeIf{it.startsWith("CardDAV")||it.startsWith("Sign-in")||it.startsWith("Contact changed")||it.startsWith("Enter ")||it.startsWith("Unsupported")||it.startsWith("This vCard UID")}?:"Request failed. Refresh before retrying."}finally{busy=false}}}
 suspend fun load(c:Dav,b:String,automatic:Boolean=false){
    if(!automatic||book!=b){directoryLoaded=false;entries=emptyList()}
    book=b;directoryRead=directoryRead.start(b)
    if(b.isNotEmpty())try{
       entries=withContext(Dispatchers.IO){c.list(b)}
       directoryLoaded=true;directoryRead=directoryRead.success(System.currentTimeMillis())
    }catch(e:kotlinx.coroutines.CancellationException){throw e}catch(e:Exception){entries=emptyList();directoryLoaded=false;directoryRead=directoryRead.fail();throw e}
 }
 val context=LocalContext.current
 val offlineStore=remember{OfflineStore(context.noBackupFilesDir)}
 var offlinePresent by remember{mutableStateOf(offlineStore.exists())}
 var offlineAvailable by remember{mutableStateOf(offlineStore.available())}
 var offlineSnapshot by remember{mutableStateOf<OfflineSnapshot?>(null)}
 var offlineSave by remember{mutableStateOf(false)}
 var offlineUnlock by remember{mutableStateOf(false)}
 var offlineRemove by remember{mutableStateOf(false)}
 var offlineEpoch by remember{mutableStateOf(0)}
 var offlineUnlockedGeneration by remember{mutableStateOf(-1L)}
 LaunchedEffect(foregroundGeneration){
    offlineSnapshot=null;offlineUnlock=false;offlineSave=false;offlineRemove=false;offlineEpoch++
 }
 BackHandler(enabled=offlineSnapshot!=null){offlineSnapshot=null;offlineEpoch++}
 var pendingExport by remember{mutableStateOf<ByteArray?>(null)}
 var exportCount by remember{mutableStateOf(0)}
 var exportConfirm by remember{mutableStateOf(false)}
 var backupOpen by remember{mutableStateOf(false)}
 var recoveryFile by remember{mutableStateOf<Pair<String,Uri>?>(null)}
 var recoveryReview by remember{mutableStateOf<RecoveryReview?>(null)}
 val recoveryLauncher=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){uri->
    choosingImport=false
    val target=importBook;importBook=""
    if(uri!=null&&client!=null&&target==book&&!busy)recoveryFile=target to uri
 }
 val backupLauncher=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")){uri->
    val bytes=pendingExport;pendingExport=null
    if(uri!=null&&bytes!=null&&!busy&&client!=null)task{
       try{withContext(Dispatchers.IO){requireNotNull(context.contentResolver.openOutputStream(uri,"w")).use{it.write(bytes)}};message="Encrypted backup saved. Keep your passphrase separately."}
       finally{bytes.fill(0)}
    }else{bytes?.fill(0)}
 }
 DisposableEffect(Unit){onDispose{pendingExport?.fill(0)}}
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
 var photoChoosing by remember{mutableStateOf(false)}
 val photoLauncher=rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()){uri->
    photoChoosing=false
    if(uri!=null&&draft!=null&&!busy)task{
       val encoded=withContext(Dispatchers.IO){ContactPhoto.select(context,uri)}
       draft=draft?.copy(photoEdit=encoded)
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
 val autoAllowed=manageCards==null&&autoRefresh&&foreground&&client!=null&&book.isNotBlank()&&directoryLoaded&&!busy&&!settingsOpen&&old==null&&draft==null&&!newBook&&!choosingImport&&!photoChoosing&&pendingImport==null&&pendingBatch==null&&pendingExport==null&&!exportConfirm&&!backupOpen&&recoveryFile==null&&recoveryReview==null&&shareFields==null&&transferMode==null&&!confirmDelete&&!discardEdit&&!showActions&&!expanded&&!showOptions&&!jumpOpen&&query.isBlank()
 LaunchedEffect(autoAllowed,client,book,directoryRead){
    if(autoAllowed&&directoryRead.phase==DirectoryRead.Phase.READY){
       val remaining=DirectoryRead.AUTO_INTERVAL_MS-(System.currentTimeMillis()-(directoryRead.lastSuccess?:System.currentTimeMillis())).coerceIn(0,DirectoryRead.AUTO_INTERVAL_MS)
       delay(remaining)
       if(manageCards==null&&foregroundNow()&&autoRefresh&&!busy&&!settingsOpen&&old==null&&draft==null&&!newBook&&!choosingImport&&!photoChoosing&&pendingImport==null&&pendingBatch==null&&pendingExport==null&&!exportConfirm&&!backupOpen&&recoveryFile==null&&recoveryReview==null&&shareFields==null&&transferMode==null&&!confirmDelete&&!discardEdit&&!showActions&&!expanded&&!showOptions&&!jumpOpen&&query.isBlank()&&directoryRead.autoDue(System.currentTimeMillis())){
          val current=client
          if(current!=null)task{load(current,book,automatic=true)}
       }
    }
 }
 val contacts=entries.filter{!it.group};val groups=entries.filter{it.group}
 val shown=remember(entries,query,filter,mode,sort){Directory.select(entries,query,filter,mode,sort)}
 val duplicateCount=remember(entries){Directory.duplicates(entries).size}
 val directoryScroll=androidx.compose.foundation.lazy.rememberLazyListState()
 val sectionStarts=remember(shown,sort){ContactPresentation.sectionStarts(shown,sort)}
 LaunchedEffect(book,filter,query,mode,sort){jumpOpen=false;directoryScroll.requestScrollToItem(0)}
 fun cancelEdit(){
    val current=draft?:return
    if(current!=(old?:Card(group=current.group)))discardEdit=true else {draft=null;editConflict=false;latestConflict=null;conflictRead=false}
 }
 BackHandler(enabled=manageCards!=null||settingsOpen||draft!=null||old!=null){if(!busy){if(manageCards!=null)manageCards=null else if(settingsOpen)settingsOpen=false else if(draft!=null)cancelEdit() else old=null}}
 fun launchContactAction(action:String,value:String){
    val target=when(action){"call","sms"->ContactPresentation.dialNumber(value);"email"->ContactPresentation.emailAddress(value);else->null}
    if(target==null){message="Unsupported contact address.";return}
    val intent=when(action){
       "call"->Intent(Intent.ACTION_DIAL,Uri.fromParts("tel",target,null))
       "sms"->Intent(Intent.ACTION_SENDTO,Uri.fromParts("smsto",target,null))
       else->Intent(Intent.ACTION_SENDTO,Uri.fromParts("mailto",target,null))
    }
    try{context.startActivity(Intent.createChooser(intent,when(action){"call"->"Open dialer";"sms"->"Open messaging app";else->"Open email app"}))}
    catch(_:Exception){message="No compatible app is available."}
 }

 fun signOut(){editConflict=false;latestConflict=null;conflictRead=false;onCaptureProtection(true);manageCards=null;autoRefresh=false;showActions=false;expanded=false;showOptions=false;jumpOpen=false;settingsOpen=false;pendingImport=null;pendingBatch=null;shareFields=null;transferMode=null;transferTarget=null;transferBook="";mode="any";sort=settings.sort;pendingExport?.fill(0);pendingExport=null;exportConfirm=false;backupOpen=false;recoveryFile=null;recoveryReview=null;client=null;books=emptyList();directoryLoaded=false;directoryRead=DirectoryRead();entries=emptyList();book="";filter="all";query="";user="";message=""}
 fun chooseImport(bulk:Boolean){
    if(book.isEmpty()||busy||choosingImport||pendingImport!=null||pendingBatch!=null)return
    importBook=book;choosingImport=true
    try{
        val types=arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream")
        if(bulk)bulkLauncher.launch(types)else importLauncher.launch(types)
    }catch(_:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}
 }
 fun prepareExport(dav:Dav){if(book.isNotEmpty()&&pendingExport==null)task{
    val fresh=withContext(Dispatchers.IO){dav.list(book)}
    pendingExport=withContext(Dispatchers.Default){BookExport.encode(fresh)}
    exportCount=fresh.size;exportConfirm=true
 }}


 Surface(Modifier.fillMaxSize(),color=MaterialTheme.colorScheme.background){
 Column(Modifier.safeDrawingPadding().imePadding().padding(horizontal=16.dp,vertical=8.dp).fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
 if(client==null||!settingsOpen&&old==null&&draft==null&&manageCards==null)Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
   Image(painterResource(R.drawable.contacts_icon),contentDescription=null,modifier=Modifier.size(if(client==null)52.dp else 38.dp))
   Column(Modifier.weight(1f)){
      Text("GOREECLOUD",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
      Text("Contacts",style=if(client==null)MaterialTheme.typography.headlineMedium else MaterialTheme.typography.headlineSmall)
      if(client==null)Text("Private address books · Radicale",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
   }
   if(client!=null)TextButton(enabled=!busy&&!choosingImport,onClick={settingsOpen=true}){GcGlyph(R.drawable.gc_settings,null,Modifier.size(20.dp));Spacer(Modifier.width(4.dp));Text("Settings")}
 }

 if(message.isNotEmpty())Surface(color=MaterialTheme.colorScheme.surfaceVariant,shape=RoundedCornerShape(16.dp),modifier=Modifier.fillMaxWidth()){Text(message,Modifier.padding(12.dp),color=MaterialTheme.colorScheme.onSurfaceVariant)}
 if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
 val c=client
 if(c==null&&offlineSnapshot!=null&&foreground&&offlineUnlockedGeneration==foregroundGeneration){
   OfflineScreen(offlineSnapshot!!){offlineSnapshot=null;offlineEpoch++}
 }else if(c==null){
   ElevatedCard(Modifier.fillMaxWidth().weight(1f),shape=RoundedCornerShape(28.dp)){
   Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
   Text("Your private directory",style=MaterialTheme.typography.headlineSmall)
   Text("Connect to your Radicale address books.",color=MaterialTheme.colorScheme.onSurfaceVariant)
   OutlinedTextField(user,{user=it},label={Text("Username")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
   OutlinedTextField(password,{password=it},label={Text("Password")},visualTransformation=PasswordVisualTransformation(),singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
   Text("Session only. No contacts permission, local contact upload, or persistent password storage.")
   Button(enabled=!busy&&user.isNotBlank()&&password.isNotBlank(),onClick={val u=user;val p=password;password="";task{val dav=Dav(u,p);val b=withContext(Dispatchers.IO){dav.books()};books=b;client=dav;load(dav,b.firstOrNull()?.href.orEmpty())}} ,modifier=Modifier.fillMaxWidth()){Text("Connect")}
   if(offlineAvailable)OutlinedButton(enabled=!busy,onClick={offlineUnlock=true},modifier=Modifier.fillMaxWidth()){Text("Open encrypted offline directory")}
   if(offlinePresent)TextButton(enabled=!busy,onClick={offlineRemove=true},modifier=Modifier.fillMaxWidth()){Text("Remove offline directory")}
   }
   }
 }else if(settingsOpen){
    SettingsScreen(settings=settings,onSettings={next->if(next.sort!=settings.sort)sort=next.sort;onSettings(next)},blockCapture=blockCapture,onCapture={block->
       onCaptureProtection(CapturePrivacy.shouldSecure(client!=null,block));blockCapture=block;onPreferenceChanged(block)
    },username=user,bookName=books.find{it.href==book}?.name.orEmpty(),bookAvailable=book.isNotEmpty()&&!choosingImport,busy=busy,readStatus=directoryRead.label(),autoRefresh=autoRefresh,onAutoRefresh={autoRefresh=it},
    onBack={settingsOpen=false},onRefresh={task{
       val fresh=withContext(Dispatchers.IO){c.books()};books=fresh;val target=fresh.firstOrNull{it.href==book}?.href?:fresh.firstOrNull()?.href.orEmpty();load(c,target)
    }},onCreateBook={settingsOpen=false;newBook=true},onImport={chooseImport(false)},onBulk={chooseImport(true)},onExport={prepareExport(c)},onBackup={if(pendingExport==null&&!busy)backupOpen=true},onRecover={
       if(!busy&&!choosingImport&&book.isNotEmpty()){
          importBook=book;choosingImport=true
          try{recoveryLauncher.launch(arrayOf("application/octet-stream","*/*"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}
       }
    },
    onOfflineSave={offlineSave=true},onOfflineRemove={offlineRemove=true},offlinePresent=offlinePresent,
    onDuplicates={filter="all";mode="duplicates";query="";settingsOpen=false},onTrash={filter="trash";mode="any";query="";settingsOpen=false},onSignOut={signOut()})
 }else if(manageCards!=null){
   BulkManageScreen(manageCards.orEmpty(),groups,busy,onCancel={manageCards=null},onApply={selected,action,target->
       task{
          manageCards=null
          val result=withContext(Dispatchers.IO){
             val fresh=c.list(book)
             val plan=if(action.startsWith("group-"))listOf(GroupMembership.plan(selected,requireNotNull(target),fresh,action)) else BulkManage.plan(selected,fresh,action)
             BulkManage.execute(plan){change->c.save(book,change.next,change.old)}
          }
          try{load(c,book);message=result.summary()}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(_:Exception){message=result.summary()+" Directory refresh failed; refresh manually."}
       }
   })
 }else if(draft!=null){
   val data=draft!!
   Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
      IconButton(enabled=!busy,onClick={cancelEdit()}){GcGlyph(R.drawable.gc_arrow_left,"Back")}
      Text(if(old==null)if(data.group)"New group" else "New contact" else if(data.group)"Edit group" else "Edit contact",style=MaterialTheme.typography.titleLarge,modifier=Modifier.weight(1f))
      Button(enabled=!busy&&!editConflict&&data.name.isNotBlank(),onClick={val prior=old;task{try{withContext(Dispatchers.IO){c.save(book,data,prior)}}catch(e:RevisionConflict){if(prior==null)throw e;editConflict=true;latestConflict=null;conflictRead=false;return@task};if(!data.group&&data.archived!=(prior?.archived?:false)){filter=if(data.archived)"archive" else "all";mode="any";query=""};draft=null;old=null;load(c,book);old=entries.firstOrNull{it.href==prior?.href}}}){Text("Save")}
   }
   if(editConflict)ElevatedCard(Modifier.fillMaxWidth()){
      Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
         Text("Contact changed elsewhere",style=MaterialTheme.typography.titleMedium)
         Text("Your draft is still here. Saving is blocked until you explicitly load the current server version.")
         if(conflictRead)Text(latestConflict?.let{"Server name: "+it.name}?: "The original contact is missing or no longer editable.")
         TextButton(enabled=!busy,onClick={task{
            val prior=old?:return@task
            val fresh=withContext(Dispatchers.IO){c.list(book)}
            latestConflict=fresh.singleOrNull{it.href==prior.href&&it.uid==prior.uid&&it.group==prior.group&&!it.trashed&&it.etag.isNotBlank()}
            conflictRead=true
         }}){Text("Check server version")}
         if(latestConflict!=null)TextButton(enabled=!busy,onClick={
            val latest=latestConflict?:return@TextButton
            old=latest;draft=latest;latestConflict=null;conflictRead=false;editConflict=false;message="Server version loaded. Review and edit again."
         }){Text("Discard draft and load server version")}
      }
   }
   Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
   Row(Modifier.fillMaxWidth().padding(vertical=6.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
      DirectoryAvatar(data,Modifier.size(72.dp))

      Column(Modifier.weight(1f)){
         Text(if(data.name.isBlank())if(data.group)"Group details" else "Contact details" else data.name,style=MaterialTheme.typography.titleMedium,maxLines=2,overflow=TextOverflow.Ellipsis)
         Text(books.find{it.href==book}?.name?.let(ContactPresentation::bookLabel)?: "Selected address book",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
      }
   }
   if(!data.group){
      val canReplacePhoto=remember(data.raw){Cards.values(data.raw,"VERSION").firstOrNull().let{it==null||it=="3.0"}}
      val hasPhoto=remember(data.raw,data.photoEdit){data.photoEdit?.isNotEmpty()?:Cards.lines(data.raw).any{Cards.key(it)=="PHOTO"}}
      Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)){
         FilledTonalButton(enabled=!busy&&!photoChoosing&&canReplacePhoto,onClick={
             photoChoosing=true
             try{photoLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))}
             catch(_:Exception){photoChoosing=false;message="No compatible photo picker."}
         }){Text(if(hasPhoto)"Change photo" else "Add photo")}
         if(hasPhoto)
             TextButton(enabled=!busy&&!photoChoosing,onClick={draft=data.copy(photoEdit="")}){Text("Remove photo")}
      }
      if(!canReplacePhoto)Text("Photo replacement is unavailable for vCard 4.0 on this server.",style=MaterialTheme.typography.bodySmall)
      if(data.photoEdit==null&&hasPhoto&&remember(data.raw){PhotoProperty.fromRaw(data.raw)==null})
          Text("Existing photo is preserved but not displayed. Replace or remove only if you intend to change it.",style=MaterialTheme.typography.bodySmall)
      if(data.photoEdit?.isNotEmpty()==true)Text("Photo will be saved to Radicale with this contact.",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
   }
   CompactContactField(data.name,{draft=data.copy(name=it)},if(data.group)"Group name" else "Name",enabled=!busy)
   if(!data.group)EditorSection("Name details","First, middle, last, prefix and suffix",false){
      val parts=data.nameEdit?:StructuredName.parse(data.raw)
      if(parts==null)Text("Advanced imported name is preserved; edit the display name separately.",style=MaterialTheme.typography.bodySmall)
      else{
         CompactContactField(parts.prefix,{draft=data.copy(nameEdit=parts.copy(prefix=it))},"Prefix",enabled=!busy)
         CompactContactField(parts.given,{draft=data.copy(nameEdit=parts.copy(given=it))},"First name",enabled=!busy)
         CompactContactField(parts.middle,{draft=data.copy(nameEdit=parts.copy(middle=it))},"Middle name",enabled=!busy)
         CompactContactField(parts.family,{draft=data.copy(nameEdit=parts.copy(family=it))},"Last name",enabled=!busy)
         CompactContactField(parts.suffix,{draft=data.copy(nameEdit=parts.copy(suffix=it))},"Suffix",enabled=!busy)
         TextButton(enabled=!busy&&StructuredName.display(parts).isNotBlank(),onClick={draft=data.copy(name=StructuredName.display(parts))}){Text("Use as display name")}
      }
   }

   if(data.group){
      Text("Group members")
      contacts.filter{it.uid.isNotEmpty()}.forEach{member->Row{Checkbox(checked=member.uid in data.members,onCheckedChange={yes->draft=data.copy(members=if(yes)data.members+member.uid else data.members-member.uid)},enabled=!busy&&!member.trashed);Text(member.name+(if(member.trashed)" (in Trash)" else if(member.archived)" (archived)" else ""),Modifier.padding(top=12.dp))}}
   }else{
      LabeledValueEditor("TEL","Phone","phone number",LabeledValues.rows(data,"TEL"),KeyboardType.Phone,!busy){draft=data.copy(phoneEdits=it)}
      LabeledValueEditor("EMAIL","Email","email address",LabeledValues.rows(data,"EMAIL"),KeyboardType.Email,!busy){draft=data.copy(emailEdits=it)}
      EditorSection("Profile and organization",if(ContactPresentation.hasProfile(data))"Details added" else "Company, nickname, dates, websites",ContactPresentation.hasProfile(old?:Card())){
         CompactContactField(data.org,{draft=data.copy(org=it)},"Organization",enabled=!busy)
         CompactContactField(data.nickname,{draft=data.copy(nickname=it)},"Nickname",enabled=!busy)
         CompactContactField(data.title,{draft=data.copy(title=it)},"Job title",enabled=!busy)
         ContactValueEditor("Website","website",data.websites,KeyboardType.Uri,!busy){draft=data.copy(websites=it)}
         CompactContactField(data.birthday,{draft=data.copy(birthday=it)},"Birthday (YYYY-MM-DD)",enabled=!busy)
         CompactContactField(data.anniversary,{draft=data.copy(anniversary=it)},"Anniversary (YYYY-MM-DD)",enabled=!busy)
      }
      EditorSection("Organization and privacy",listOfNotNull("Favorite".takeIf{data.favorite},"Archived".takeIf{data.archived}).joinToString(" · ").ifBlank{"Favorite or archive"},false){
         Row{Checkbox(checked=data.favorite,onCheckedChange={draft=data.copy(favorite=it)},enabled=!busy);Text("Favorite contact",Modifier.padding(top=12.dp))}
         Row{Checkbox(checked=data.archived,onCheckedChange={draft=data.copy(archived=it)},enabled=!busy);Text("Archive contact",Modifier.padding(top=12.dp))}
         Text("Archive preserves the Radicale contact. Other CardDAV clients may still display it.",style=MaterialTheme.typography.bodySmall)
      }
      EditorSection("Postal addresses",if(data.addresses.isEmpty())"Add a mailing address" else "${data.addresses.size} addresses",false){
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
      }
      EditorSection("Relationships",if(data.relationships.isEmpty())"Add related people" else "${data.relationships.size} relationships",false){
      Text("Names only; no automatic reciprocal links or access permissions.",style=MaterialTheme.typography.bodySmall)
      if(data.unsupportedRelationships>0)Text("${data.unsupportedRelationships} advanced imported relationships preserved.")
      data.relationships.forEachIndexed{i,r->
         HorizontalDivider()
         DetailTypePicker("Relationship type",r.type,Details.relationTypes,!busy){t->draft=data.copy(relationships=data.relationships.mapIndexed{j,v->if(j==i)v.copy(type=t) else v})}
         OutlinedTextField(r.name,{name->draft=data.copy(relationships=data.relationships.mapIndexed{j,v->if(j==i)v.copy(name=name) else v})},label={Text("Related person")},modifier=Modifier.fillMaxWidth(),enabled=!busy)
         OutlinedButton(enabled=!busy,onClick={draft=data.copy(relationships=data.relationships.filterIndexed{j,_->j!=i})}){Text("Remove relationship")}
      }
      OutlinedButton(enabled=!busy&&data.relationships.size<40,onClick={draft=data.copy(relationships=data.relationships+Relationship())}){Text("Add relationship")}
      }
      EditorSection("Private notes",if(data.note.isBlank())"Add a note" else "Note added",false){
         CompactContactField(data.note,{draft=data.copy(note=it)},"Notes",enabled=!busy,singleLine=false)
      }
   }
   if(old!=null&&!data.group)OutlinedButton(enabled=!busy&&pendingExport==null,onClick={shareFields=ShareFields()}){Text("Prepare contact share")}
   if(old!=null)OutlinedButton(enabled=!busy,onClick={confirmDelete=true}){Text(if(data.group)"Delete permanently" else "Move to Trash")}
   }
   TextButton(enabled=!busy,onClick={cancelEdit()},modifier=Modifier.align(Alignment.CenterHorizontally)){Text("Cancel")}
 }else if(old!=null){
   val saved=old!!
   key(saved.href){ContactProfile(
      card=saved,groups=groups,contacts=contacts,busy=busy,
      onBack={old=null},
      onEdit={draft=saved},
      onShare={shareFields=ShareFields()},
      onDelete={confirmDelete=true},
      onCopy={transferTarget=null;transferBook=book;transferMode="copy"},
      onCombine={transferTarget=null;transferMode="combine"},
      onRestore={task{
          withContext(Dispatchers.IO){c.save(book,saved.copy(trashed=false),saved)}
          filter=if(saved.archived)"archive" else "all";mode="any";query="";old=null;load(c,book)
          message="Contact restored."
      }},
      onFavorite={task{
          withContext(Dispatchers.IO){c.save(book,saved.copy(favorite=!saved.favorite),saved)}
          old=null;load(c,book);old=entries.firstOrNull{it.href==saved.href}
      }},
      onArchive={task{
          withContext(Dispatchers.IO){c.save(book,saved.copy(archived=!saved.archived),saved)}
          filter=if(saved.archived)"all" else "archive";mode="any";query="";old=null;load(c,book)
          old=entries.firstOrNull{it.href==saved.href}
      }},
      onMember={old=it},
      onGroup={filter="g:"+it.href;mode="any";query="";old=null},
      onAction={kind,value->launchContactAction(kind,value)},
      canShare=pendingExport==null
   )}
 }else{
   Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
      Box(Modifier.weight(1f)){
         Surface(shape=RoundedCornerShape(18.dp),color=MaterialTheme.colorScheme.surface,modifier=Modifier.fillMaxWidth().clickable(enabled=!busy,onClick={expanded=true}).semantics{contentDescription="Address book: "+(books.find{it.href==book}?.name?:"Choose address book")}){
            Row(Modifier.fillMaxWidth().heightIn(min=48.dp).padding(horizontal=12.dp,vertical=8.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)){
               GcGlyph(R.drawable.gc_folder,null,Modifier.size(20.dp))
               Column(Modifier.weight(1f)){
                  Text("ADDRESS BOOK",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                  Text(books.find{it.href==book}?.name?.let(ContactPresentation::bookLabel)?:"Choose address book",style=MaterialTheme.typography.titleSmall,maxLines=1,overflow=TextOverflow.Ellipsis)
               }
               GcGlyph(R.drawable.gc_chevron_down,null,Modifier.size(20.dp))
            }
         }
         DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}){
            books.forEach{b->DropdownMenuItem(text={Column{Text(ContactPresentation.bookLabel(b.name));Text(b.name,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}},trailingIcon={if(b.href==book)GcGlyph(R.drawable.gc_check,"Selected")},onClick={expanded=false;filter="all";mode="any";query="";task{load(c,b.href)}})}
            DropdownMenuItem(text={Text("New address book")},leadingIcon={GcGlyph(R.drawable.gc_plus,null)},onClick={expanded=false;newBook=true})
         }
      }
      Box{
         IconButton(enabled=!busy&&!choosingImport,onClick={showActions=true}){GcGlyph(R.drawable.gc_more,"Actions")}
         DropdownMenu(expanded=showActions,onDismissRequest={showActions=false}){
            DropdownMenuItem(text={Text("New address book")},leadingIcon={GcGlyph(R.drawable.gc_plus,null)},onClick={showActions=false;newBook=true})
            DropdownMenuItem(text={Text("New group")},leadingIcon={GcGlyph(R.drawable.gc_users,null)},enabled=book.isNotEmpty(),onClick={showActions=false;old=null;draft=Card(group=true)})
            DropdownMenuItem(text={Text("Refresh")},leadingIcon={GcGlyph(R.drawable.gc_sync,null)},enabled=book.isNotEmpty(),onClick={showActions=false;task{load(c,book)}})
            DropdownMenuItem(text={Text("Manage contacts")},leadingIcon={GcGlyph(R.drawable.gc_users,null)},enabled=directoryLoaded&&BulkManage.available(shown).isNotEmpty(),onClick={showActions=false;manageCards=shown.filter{card->BulkManage.actions.any{BulkManage.eligible(card,it.first)}}})
            DropdownMenuItem(text={Text("Import vCard")},leadingIcon={GcGlyph(R.drawable.gc_upload,null)},enabled=book.isNotEmpty()&&pendingImport==null&&pendingBatch==null,onClick={showActions=false;importBook=book;choosingImport=true;try{importLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}})
            DropdownMenuItem(text={Text("Import multiple vCards")},leadingIcon={GcGlyph(R.drawable.gc_upload,null)},enabled=book.isNotEmpty()&&pendingImport==null&&pendingBatch==null,onClick={showActions=false;importBook=book;choosingImport=true;try{bulkLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}})
            DropdownMenuItem(text={Text("Encrypted backup")},leadingIcon={GcGlyph(R.drawable.gc_shield,null)},enabled=book.isNotEmpty()&&pendingExport==null,onClick={showActions=false;backupOpen=true})
            DropdownMenuItem(text={Text("Export address book")},leadingIcon={GcGlyph(R.drawable.gc_download,null)},enabled=book.isNotEmpty()&&pendingExport==null,onClick={showActions=false;task{
               val fresh=withContext(Dispatchers.IO){c.list(book)}
               pendingExport=withContext(Dispatchers.Default){BookExport.encode(fresh)}
               exportCount=fresh.size;exportConfirm=true
            }})
            HorizontalDivider()
            DropdownMenuItem(text={Text("Trash")},leadingIcon={GcGlyph(R.drawable.gc_folder,null)},onClick={showActions=false;filter="trash";mode="any";query=""})
            DropdownMenuItem(text={Text("Settings")},leadingIcon={GcGlyph(R.drawable.gc_shield,null)},onClick={showActions=false;settingsOpen=true})
            DropdownMenuItem(text={Text("Sign out")},leadingIcon={GcGlyph(R.drawable.gc_arrow_left,null)},onClick={showActions=false;signOut()})
         }
      }
   }
   if(books.isEmpty()){
      ElevatedCard(Modifier.fillMaxWidth(),shape=RoundedCornerShape(24.dp)){Column(Modifier.padding(20.dp)){Text("No address books",style=MaterialTheme.typography.titleLarge);Text("Create one to begin.");Button(enabled=!busy,onClick={newBook=true}){Text("New address book")}}}
   }else {
      TextField(query,{query=it},colors=TextFieldDefaults.colors(focusedContainerColor=MaterialTheme.colorScheme.surface,unfocusedContainerColor=MaterialTheme.colorScheme.surface,focusedIndicatorColor=androidx.compose.ui.graphics.Color.Transparent,unfocusedIndicatorColor=androidx.compose.ui.graphics.Color.Transparent),placeholder={Text(if(filter=="groups")"Search groups" else "Search contacts")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy,shape=RoundedCornerShape(28.dp),leadingIcon={GcGlyph(R.drawable.gc_search,null)},trailingIcon={if(query.isNotEmpty())IconButton(onClick={query=""},enabled=!busy){GcGlyph(R.drawable.gc_close,"Clear search")}})
      Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(4.dp)){
         Column(Modifier.weight(1f)){
            Text(when(filter){"groups"->"Groups";"favorites"->"Favorites";"archive"->"Archived";"trash"->"Trash";"all"->"All contacts";else->groups.find{"g:"+it.href==filter}?.name?:"Group members"},style=MaterialTheme.typography.titleLarge,maxLines=1,overflow=TextOverflow.Ellipsis)
            Text(if(!directoryLoaded)if(busy)"Loading…" else "Not loaded" else "${shown.size} "+if(filter=="groups")if(shown.size==1)"group" else "groups" else if(shown.size==1)"contact" else "contacts",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
         }
         if(filter=="trash")TextButton(onClick={filter="all";mode="any";query=""},enabled=!busy){Text("Contacts")}
         if(filter.startsWith("g:"))TextButton(onClick={filter="groups";mode="any";query=""},enabled=!busy){Text("Groups")}
         IconButton(onClick={task{load(c,book)}},enabled=!busy&&book.isNotEmpty()){GcGlyph(R.drawable.gc_sync,"Refresh directory")}
         val modes=listOf("any" to "All entries","phone" to "With phone","email" to "With email","duplicates" to "Possible duplicates ($duplicateCount)")
         val sorts=listOf("name" to "Name A–Z","reverse" to "Name Z–A","org" to "Organization")
         Box{
           IconButton(onClick={showOptions=true},enabled=!busy){GcGlyph(R.drawable.gc_filter,"Filter and sort")}
           DropdownMenu(expanded=showOptions,onDismissRequest={showOptions=false}){
             if(filter!="groups"&&filter!="trash"){
               modes.forEach{(id,label)->DropdownMenuItem(text={Text((if(mode==id)"✓  " else "")+label)},onClick={mode=id;showOptions=false})}
               HorizontalDivider()
             }
             sorts.forEach{(id,label)->DropdownMenuItem(text={Text((if(sort==id)"✓  " else "")+label)},onClick={sort=id;showOptions=false})}
           }
         }
      }
      Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
         Text(directoryRead.label(),modifier=Modifier.weight(1f),style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
         if(directoryLoaded&&sectionStarts.size>1){
            Box{
               TextButton(enabled=!busy,onClick={jumpOpen=true}){Text("Jump to")}
               DropdownMenu(expanded=jumpOpen,onDismissRequest={jumpOpen=false}){
                  sectionStarts.forEach{(letter,index)->
                     DropdownMenuItem(text={Text(letter)},onClick={
                        jumpOpen=false
                        if(index in shown.indices)directoryScroll.requestScrollToItem(index)
                     })
                  }
               }
            }
         }
      }
      if(mode!="any"&&filter!="groups")Text(if(mode=="duplicates")"Possible matches only · no automatic merge" else if(mode=="phone")"Showing contacts with phone numbers" else "Showing contacts with email addresses",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
      Box(Modifier.weight(1f).fillMaxWidth()){
         if(!directoryLoaded){
            Column(Modifier.align(Alignment.Center).padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(12.dp)){
               if(busy){CircularProgressIndicator();Text("Loading address book…")}
               else{Text("Address book not loaded",style=MaterialTheme.typography.titleMedium);OutlinedButton(onClick={task{load(c,book)}}){Text("Retry")}}
            }
         }else if(shown.isEmpty()){
            Column(Modifier.align(Alignment.Center).padding(20.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(8.dp)){
               Surface(shape=CircleShape,color=MaterialTheme.colorScheme.primaryContainer,modifier=Modifier.size(56.dp)){
                  Box(contentAlignment=Alignment.Center){GcGlyph(if(filter=="groups")R.drawable.gc_users else R.drawable.gc_user,null,Modifier.size(32.dp))}
               }
               Text(if(query.isNotBlank())"No matching entries" else when(filter){"favorites"->"No favorites yet";"archive"->"No archived contacts";"trash"->"Trash is empty";"groups"->"No groups yet";else->"No contacts in this book"},style=MaterialTheme.typography.titleMedium,textAlign=TextAlign.Center)
               Text(if(query.isNotBlank())"Try another name or number." else when(filter){"favorites"->"Open a contact and mark it as a favorite.";"archive"->"Archived contacts will appear here.";"trash"->"Contacts moved to Trash can be restored here.";"groups"->"Create a group to organize contacts.";else->"Create a contact or import a vCard into the selected address book."},style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant,textAlign=TextAlign.Center)
               if(!busy&&query.isBlank()&&mode=="any"&&filter=="all"){
                  Button(onClick={old=null;draft=Card()}){GcGlyph(R.drawable.gc_plus,null,Modifier.size(18.dp));Spacer(Modifier.width(8.dp));Text("New contact")}
                  TextButton(onClick={importBook=book;choosingImport=true;try{importLauncher.launch(arrayOf("text/vcard","text/x-vcard","text/plain","application/octet-stream"))}catch(e:Exception){choosingImport=false;importBook="";message="No compatible document chooser."}},enabled=!choosingImport&&pendingImport==null&&pendingBatch==null){Text("Import vCard")}
               }
            }
         }else LazyColumn(Modifier.fillMaxSize(),state=directoryScroll,contentPadding=PaddingValues(bottom=84.dp)){
            items(shown.size,key={shown[it].href}){index->
               val item=shown[index]
               val section=ContactPresentation.section(item.name)
               if(sort!="org"&&(index==0||ContactPresentation.section(shown[index-1].name)!=section)){
                 Text(section,Modifier.padding(start=8.dp,top=14.dp,bottom=6.dp),style=MaterialTheme.typography.labelLarge,color=MaterialTheme.colorScheme.primary)
               }
               ContactListRow(item,enabled=!busy,onClick={old=item;draft=null})
            }
         }
         if(!busy&&filter!="trash"&&directoryLoaded&&!(shown.isEmpty()&&query.isBlank()&&mode=="any"&&filter=="all"))ExtendedFloatingActionButton(onClick={if(filter=="groups"){old=null;draft=Card(group=true)}else{old=null;draft=Card()}},modifier=Modifier.align(Alignment.BottomEnd).padding(end=4.dp,bottom=8.dp).semantics{contentDescription=if(filter=="groups")"New group" else "New contact"},icon={GcGlyph(R.drawable.gc_plus,null)},text={Text(if(filter=="groups")"New group" else "New contact")})
      }
      GoreeFloatingNavigationBar(destinations=listOf(
         GoreeDestination("all","Contacts"){GcGlyph(R.drawable.gc_user,null)},
         GoreeDestination("favorites","Favorites"){GcGlyph(R.drawable.gc_sparkle,null)},
         GoreeDestination("groups","Groups"){GcGlyph(R.drawable.gc_users,null)},
         GoreeDestination("archive","Archive"){GcGlyph(R.drawable.gc_folder,null)}
      ),selectedId=if(filter.startsWith("g:"))"groups" else if(filter=="trash")"all" else filter,onDestinationSelected={id->if(!busy){filter=id;mode="any";query=""}})
   }
   if(newBook)AlertDialog(properties=captureDialogProperties,onDismissRequest={if(!busy)newBook=false},title={Text("Create address book")},text={OutlinedTextField(bookName,{bookName=it},label={Text("Name")})},confirmButton={Button(enabled=!busy&&bookName.isNotBlank(),onClick={task{val b=withContext(Dispatchers.IO){c.createBook(bookName)};books=withContext(Dispatchers.IO){c.books()};newBook=false;bookName="";filter="all";load(c,b)}}){Text("Create")}},dismissButton={TextButton(onClick={newBook=false},enabled=!busy){Text("Cancel")}})
 }
 if(discardEdit&&draft!=null){
    AlertDialog(properties=captureDialogProperties,onDismissRequest={discardEdit=false},title={Text("Discard changes?")},text={Text("Unsaved changes will be lost.")},confirmButton={TextButton(onClick={discardEdit=false;draft=null;editConflict=false;latestConflict=null;conflictRead=false}){Text("Discard")}},dismissButton={TextButton(onClick={discardEdit=false}){Text("Keep editing")}})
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
 if(offlineSave&&c!=null){
    var pass by remember{mutableStateOf("")};var again by remember{mutableStateOf("")}
    fun close(){pass="";again="";offlineSave=false}
    AlertDialog(properties=androidx.compose.ui.window.DialogProperties(securePolicy=androidx.compose.ui.window.SecureFlagPolicy.SecureOn),onDismissRequest={if(!busy)close()},title={Text("Save offline directory?")},text={Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
       Text("Opt in to one encrypted copy of the selected address book on this device. Only active contact names, organizations, phone numbers and emails are stored. No photos, notes, groups, Trash, archives, raw vCards or sign-in password. The copy is read-only, can become stale, and remains after sign-out until removed.")
       Text("Use a unique passphrase. Remove the old copy before creating a new one.")
       OutlinedTextField(pass,{if(it.length<=256)pass=it},label={Text("Offline passphrase")},visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),singleLine=true)
       OutlinedTextField(again,{if(it.length<=256)again=it},label={Text("Confirm offline passphrase")},visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),singleLine=true)
    }},confirmButton={Button(enabled=!busy&&!offlinePresent&&book.isNotEmpty()&&pass.length in 12..256&&pass==again,onClick={
       val secret=pass.toCharArray();val owner=user;val target=book;val label=books.find{it.href==target}?.name?:target;close()
       task{try{
          val fresh=withContext(Dispatchers.IO){c.list(target)}
          val snapshot=withContext(Dispatchers.Default){OfflineDirectory.capture(owner,target,label,System.currentTimeMillis(),fresh)}
          withContext(Dispatchers.IO){offlineStore.save(snapshot,secret)}
          message="Encrypted offline directory saved. Sign out to open it locally."
       }finally{secret.fill(0.toChar());offlinePresent=offlineStore.exists();offlineAvailable=offlineStore.available()}}
    }){Text("Encrypt and save locally")}},dismissButton={TextButton(onClick={close()}){Text("Cancel")}})
 }
 if(offlineUnlock&&c==null){
    var account by remember{mutableStateOf(user)};var pass by remember{mutableStateOf("")}
    fun close(){account="";pass="";offlineUnlock=false}
    AlertDialog(properties=androidx.compose.ui.window.DialogProperties(securePolicy=androidx.compose.ui.window.SecureFlagPolicy.SecureOn),onDismissRequest={if(!busy)close()},title={Text("Unlock offline directory")},text={Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
       Text("Local read-only access. No Radicale connection or account authentication is performed.")
       OutlinedTextField(account,{if(it.length<=80)account=it},label={Text("Saved account username")},singleLine=true)
       OutlinedTextField(pass,{if(it.length<=256)pass=it},label={Text("Offline passphrase")},visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),singleLine=true)
    }},confirmButton={Button(enabled=!busy&&account.isNotBlank()&&pass.length in 12..256,onClick={
       val owner=account;val secret=pass.toCharArray();val epoch=offlineEpoch;val generation=generationNow();close()
       task{try{
          val snapshot=withContext(Dispatchers.IO){offlineStore.unlock(owner,secret)}
          if(foregroundNow()&&epoch==offlineEpoch&&generation==generationNow()&&client==null){offlineUnlockedGeneration=generation;offlineSnapshot=snapshot}
       }finally{secret.fill(0.toChar())}}
    }){Text("Unlock locally")}},dismissButton={TextButton(onClick={close()}){Text("Cancel")}})
 }
 if(offlineRemove){
    AlertDialog(onDismissRequest={if(!busy)offlineRemove=false},title={Text("Remove local offline directory?")},text={Text("Delete the encrypted cache from this installation. This does not delete or change anything in Radicale. File deletion is not guaranteed forensic erasure.")},confirmButton={Button(enabled=!busy,onClick={
       offlineRemove=false;offlineSnapshot=null;offlineEpoch++
       task{try{withContext(Dispatchers.IO){offlineStore.remove()};message="Offline directory removed."}finally{offlinePresent=offlineStore.exists();offlineAvailable=offlineStore.available()}}
    }){Text("Remove local copy")}},dismissButton={TextButton(onClick={offlineRemove=false}){Text("Cancel")}})
 }
 if(recoveryFile!=null&&c!=null){
    val (target,uri)=recoveryFile!!
    var pass by remember{mutableStateOf("")}
    fun closeRecovery(){pass="";recoveryFile=null}
    AlertDialog(properties=androidx.compose.ui.window.DialogProperties(securePolicy=androidx.compose.ui.window.SecureFlagPolicy.SecureOn),onDismissRequest={if(!busy)closeRecovery()},title={Text("Unlock encrypted backup")},text={Column(Modifier.verticalScroll(rememberScrollState())){
       Text("Destination: "+(books.find{it.href==target}?.name?:"Selected book"))
       Text("Decryption and preview are local. No contacts are written until you confirm.")
       OutlinedTextField(pass,{if(it.length<=256)pass=it},label={Text("Backup passphrase")},visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),singleLine=true,enabled=!busy)
    }},confirmButton={Button(enabled=!busy&&target==book&&pass.length in 12..256,onClick={
       val secret=pass.toCharArray();closeRecovery()
       task{try{
          val envelope=withContext(Dispatchers.IO){requireNotNull(context.contentResolver.openInputStream(uri)).use{BackupRecovery.readBounded(it)}}
          val data=try{withContext(Dispatchers.Default){BackupRecovery.unlock(envelope,secret)}}finally{envelope.fill(0)}
          val fresh=withContext(Dispatchers.IO){c.list(target)}
          recoveryReview=RecoveryReview(target,data,BulkImport.plan(data.contacts,fresh),GroupRecovery.preview(data.groupCards,fresh))
       }finally{secret.fill('\u0000')}}
    }){Text("Unlock and review")}},dismissButton={TextButton(enabled=!busy,onClick={closeRecovery()}){Text("Cancel")}})
 }
 if(recoveryReview!=null&&c!=null){
    val review=recoveryReview!!
    AlertDialog(properties=androidx.compose.ui.window.DialogProperties(securePolicy=androidx.compose.ui.window.SecureFlagPolicy.SecureOn),onDismissRequest={if(!busy)recoveryReview=null},title={Text("Review backup recovery")},text={Column(Modifier.verticalScroll(rememberScrollState())){
       Text("Destination: "+(books.find{it.href==review.target}?.name?:"Selected book"))
       Text("${review.plan.ready.size} missing contacts · ${review.plan.skipped.size} existing UID matches")
       Text(review.data.groups.toString()+" group records · "+(review.data.groups-review.data.groupCards.size)+" unsupported groups · "+review.data.unsupported+" unsupported contacts")
       Text("Group recovery is separate. Restore missing individual contacts first, then reopen this backup. Only verified active members in the selected book can be linked. Existing group UIDs are skipped.")
       review.groupPlans.forEach{plan->
          Text(plan.group.name+" — "+plan.status,style=MaterialTheme.typography.titleSmall)
          if(plan.ready){
             Text(if(plan.members.isEmpty())"No members" else plan.members.joinToString(", "){it.name})
             OutlinedButton(enabled=!busy&&review.target==book,onClick={task{
                recoveryReview=null
                withContext(Dispatchers.IO){c.restoreGroup(review.target,plan)}
                filter="groups";mode="any";query=""
                try{load(c,review.target);message="Group restored and verified."}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(_:Exception){message="Group restored and verified. Refresh directory manually."}
             }}){Text("Restore group: "+plan.group.name)}
          }
       }
       val skipped=review.plan.skipped.map{it.uid}.toSet()
       review.data.contacts.forEach{Text(it.name+" — "+if(it.uid in skipped)"Skip existing" else "Add")}
       Text("Only reviewed missing individual contacts will be sent to Radicale, including private fields and original Trash/archive status. Existing UIDs are rechecked. No overwrite. Stops on first failure; partial completion possible.")
       if(!review.canRestore)Text("Recovery requires 1–50 missing supported contacts totaling at most 4 MiB. Larger recoveries are not supported yet.")
    }},confirmButton={Button(enabled=!busy&&review.target==book&&review.canRestore,onClick={task{
       recoveryReview=null
       val result=withContext(Dispatchers.IO){c.importBatch(review.target,review.plan.ready)}
       val summary=result.summary()+" Existing preview matches, groups and unsupported records were excluded."
       filter="all";mode="any";query=""
       try{load(c,review.target);message=summary}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(e:Exception){message=summary+" Directory refresh failed; refresh manually."}
    }}){Text("Restore missing contacts")}},dismissButton={TextButton(enabled=!busy,onClick={recoveryReview=null}){Text("Cancel recovery")}})
 }
 if(backupOpen&&c!=null){
    var pass by remember{mutableStateOf("")}
    var confirmPass by remember{mutableStateOf("")}
    val valid=pass.length in 12..256&&pass==confirmPass
    fun closeBackup(){pass="";confirmPass="";backupOpen=false}
    AlertDialog(properties=androidx.compose.ui.window.DialogProperties(securePolicy=androidx.compose.ui.window.SecureFlagPolicy.SecureOn),onDismissRequest={if(!busy)closeBackup()},title={Text("Encrypted address book backup")},text={Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
       Text("Address book: "+(books.find{it.href==book}?.name?:"Selected book"))
       Text("Includes all contacts, groups, Trash and private fields from a fresh server read. Only encrypted bytes are saved. Recovery can add missing supported individual contacts and separately restore simple groups with verified active members. Unsupported records are excluded. A lost passphrase cannot be recovered.")
       OutlinedTextField(pass,{if(it.length<=256)pass=it},label={Text("Backup passphrase")},visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),singleLine=true,enabled=!busy)
       OutlinedTextField(confirmPass,{if(it.length<=256)confirmPass=it},label={Text("Confirm backup passphrase")},visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),singleLine=true,enabled=!busy)
       Text("Use a unique passphrase of at least 12 characters, not your Radicale password.")
    }},confirmButton={Button(enabled=valid&&!busy&&pendingExport==null&&book.isNotEmpty(),onClick={
       val secret=pass.toCharArray();val target=book;closeBackup()
       task{try{
          val fresh=withContext(Dispatchers.IO){c.list(target)}
          pendingExport=withContext(Dispatchers.Default){BookExport.encrypted(fresh,secret)}
          try{backupLauncher.launch("GoreeCloud-Contacts.gccbackup")}catch(e:Exception){pendingExport?.fill(0);pendingExport=null;throw e}
       }finally{secret.fill('\u0000')}}
    }){Text("Encrypt and save")}},dismissButton={TextButton(enabled=!busy,onClick={closeBackup()}){Text("Cancel")}})
 }
 if(exportConfirm)AlertDialog(properties=captureDialogProperties,onDismissRequest={exportConfirm=false;pendingExport?.fill(0);pendingExport=null},title={Text("Export address book?")},text={Text("Export "+exportCount+" vCards including groups, Trash and private fields. The file is unencrypted; choose a private destination.")},confirmButton={Button(onClick={exportConfirm=false;exportLauncher.launch("GoreeCloud-Contacts.vcf")}){Text("Choose destination")}},dismissButton={TextButton(onClick={exportConfirm=false;pendingExport?.fill(0);pendingExport=null}){Text("Cancel")}})
 if(transferMode!=null&&old!=null&&c!=null){
    val source=old!!
    val copy=transferMode=="copy"
    val candidates=contacts.filter{ContactTransfer.eligible(it)&&it.href!=source.href&&it.uid!=source.uid}
    val plan=remember(source,transferTarget,copy){if(copy||transferTarget!=null)runCatching{ContactTransfer.plan(source,transferTarget)}.getOrNull()else null}
    fun closeTransfer(){transferMode=null;transferTarget=null;transferBook=""}
    AlertDialog(properties=captureDialogProperties,onDismissRequest={if(!busy)closeTransfer()},title={Text(if(copy)"Duplicate selected contact fields" else "Combine contact methods")},
      text={Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Text("Source: "+source.name)
        if(!copy){
          Text("Choose the contact to receive missing phone and email fields. Both originals remain; the source is not deleted.")
          if(candidates.isEmpty())Text("No other active contacts in this book.")
          candidates.forEach{target->Row(verticalAlignment=Alignment.CenterVertically){
             RadioButton(selected=transferTarget?.href==target.href,onClick={transferTarget=target},enabled=!busy)
             Text(target.name,Modifier.weight(1f))
          }}
        }else{
           Text("Choose the destination address book. The original remains unchanged.")
           books.forEach{destination->Row(verticalAlignment=Alignment.CenterVertically){
              RadioButton(selected=transferBook==destination.href,onClick={transferBook=destination.href},enabled=!busy)
              Text(destination.name,Modifier.weight(1f))
           }}
           Text("Creates a new contact with a new UID, name, organization and supported phone/email fields only. Photos, notes, addresses, groups and other metadata are not copied.")
        }
        if(plan!=null){
           Text("Preview: "+plan.phones.size+" phone(s), "+plan.emails.size+" email(s) to add. "+plan.skipped+" duplicate or unsupported fields skipped.")
           plan.phones.forEach{Text(LabeledValues.label(it.type)+": "+it.value)}
           plan.emails.forEach{Text(LabeledValues.label(it.type)+": "+it.value)}
        }else if(copy||transferTarget!=null)Text("Unsupported transfer.")
        if(!copy)Text("Existing target details and preferences remain unchanged. New methods are not marked preferred.")
      }},confirmButton={Button(enabled=!busy&&plan!=null&&(if(copy)books.any{it.href==transferBook} else plan.phones.isNotEmpty()||plan.emails.isNotEmpty()),onClick={
         val selected=transferTarget
         val destination=if(copy)transferBook else book
         closeTransfer()
         task{
            withContext(Dispatchers.IO){
               val latest=c.list(book);val freshSource=ContactTransfer.verify(source,latest)
               val freshTarget=selected?.let{ContactTransfer.verify(it,latest)}
               val freshPlan=ContactTransfer.plan(freshSource,freshTarget)
               val confirmedBook=if(copy)ContactTransfer.verifyDestination(destination,c.books()) else book
               c.save(confirmedBook,freshPlan.data,freshTarget)
            }
            old=null;draft=null;filter="all";mode="any";query="";load(c,book)
            message=if(copy)if(destination==book)"Contact copy created." else "Contact copy created in destination address book." else "Contact methods combined. Source retained."
         }
      }){Text(if(copy)"Create copy" else "Add methods")}},dismissButton={TextButton(enabled=!busy,onClick={closeTransfer()}){Text("Cancel")}})
 }
 if(confirmDelete&&old!=null&&c!=null){
    val prior=old!!
    val permanent=prior.group||prior.trashed
    AlertDialog(properties=captureDialogProperties,onDismissRequest={confirmDelete=false},
       title={Text(if(permanent)"Permanently delete?" else "Move to Trash?")},
       text={Text(if(prior.group)"Delete this group, not its contacts." else if(permanent)"Remove this contact from Radicale permanently. Group references may remain. This cannot be undone here." else "Hide this contact from normal GoreeCloud directories. Restore it from Trash at any time. Other CardDAV clients may still display it.")},
       confirmButton={Button(enabled=!busy,onClick={confirmDelete=false;task{
          withContext(Dispatchers.IO){if(permanent)c.remove(book,prior) else c.save(book,prior.copy(trashed=true),prior)}
          old=null;draft=null;load(c,book);message=if(permanent)"Deleted permanently." else "Moved to Trash."
       }}){Text(if(permanent)"Delete permanently" else "Move to Trash")}},dismissButton={TextButton(onClick={confirmDelete=false}){Text("Cancel")}})
 }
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

@Composable private fun ContactValueEditor(label:String,addLabel:String,values:List<String>,keyboard:KeyboardType,enabled:Boolean,onChange:(List<String>)->Unit){
    val current=values.ifEmpty{listOf("")}
    current.forEachIndexed{i,value->
       Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
          CompactContactField(value,{next->onChange(current.mapIndexed{j,previous->if(i==j)next else previous})},if(current.size==1)label else "$label ${i+1}",modifier=Modifier.weight(1f),enabled=enabled,keyboard=keyboard)
          if(values.isNotEmpty())IconButton(enabled=enabled,onClick={onChange(current.filterIndexed{j,_->j!=i})}){GcGlyph(R.drawable.gc_close,"Remove $label ${i+1}")}
       }
    }
    TextButton(enabled=enabled&&current.size<40,onClick={onChange(current+"")},contentPadding=PaddingValues(horizontal=8.dp,vertical=0.dp)){GcGlyph(R.drawable.gc_plus,null,Modifier.size(18.dp));Spacer(Modifier.width(6.dp));Text("Add $addLabel")}
}

@Composable private fun CompactContactField(value:String,onChange:(String)->Unit,label:String,modifier:Modifier=Modifier.fillMaxWidth(),enabled:Boolean=true,keyboard:KeyboardType=KeyboardType.Text,singleLine:Boolean=true){
    TextField(value,onChange,modifier=modifier,label={Text(label)},singleLine=singleLine,enabled=enabled,keyboardOptions=KeyboardOptions(keyboardType=keyboard),
        shape=RoundedCornerShape(16.dp),colors=TextFieldDefaults.colors(
            focusedContainerColor=MaterialTheme.colorScheme.surface,
            unfocusedContainerColor=MaterialTheme.colorScheme.surface,
            focusedIndicatorColor=MaterialTheme.colorScheme.primary,
            unfocusedIndicatorColor=androidx.compose.ui.graphics.Color.Transparent))
}
@Composable private fun EditorSection(title:String,summary:String,initiallyExpanded:Boolean,content:@Composable ColumnScope.()->Unit){
    var expanded by remember{mutableStateOf(initiallyExpanded)}
    Surface(shape=RoundedCornerShape(18.dp),color=MaterialTheme.colorScheme.surface,modifier=Modifier.fillMaxWidth()){
        Column{
            Row(Modifier.fillMaxWidth().clickable{expanded=!expanded}.semantics{contentDescription=title+if(expanded)", expanded" else ", collapsed"}.padding(14.dp),
                verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
                Column(Modifier.weight(1f)){
                    Text(title,style=MaterialTheme.typography.titleSmall)
                    Text(summary,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                }
                GcGlyph(if(expanded)R.drawable.gc_chevron_down else R.drawable.gc_chevron_right,null,Modifier.size(20.dp))
            }
            if(expanded)Column(Modifier.fillMaxWidth().padding(horizontal=12.dp).padding(bottom=12.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
        }
    }
}

@Composable private fun LabeledValueEditor(key:String,label:String,addLabel:String,rows:List<LabeledValue>,keyboard:KeyboardType,enabled:Boolean,onChange:(List<LabeledValue>)->Unit){
    val current=rows.ifEmpty{listOf(LabeledValue())}
    current.forEachIndexed{i,row->
        fun update(next:LabeledValue){onChange(current.mapIndexed{j,v->if(i==j)next else v})}
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
            CompactContactField(row.value,{update(row.copy(value=it))},if(current.size==1)label else "$label ${i+1}",Modifier.weight(1f),enabled&&row.editable,keyboard)
            if(rows.isNotEmpty()&&row.editable)IconButton(enabled=enabled,onClick={onChange(current.filterIndexed{j,_->j!=i})}){GcGlyph(R.drawable.gc_close,"Remove $label ${i+1}")}
        }
        if(row.editable){
            var open by remember(i,row.source){mutableStateOf(false)}
            Box{
                TextButton(enabled=enabled,onClick={open=true}){Text("$label type: "+LabeledValues.label(row.type));GcGlyph(R.drawable.gc_chevron_down,null,Modifier.size(18.dp))}
                DropdownMenu(expanded=open,onDismissRequest={open=false}){
                    LabeledValues.options(key).forEach{type->DropdownMenuItem(text={Text(LabeledValues.label(type))},onClick={open=false;update(row.copy(type=type))})}
                }
            }
            Row(verticalAlignment=Alignment.CenterVertically){Checkbox(checked=row.preferred,enabled=enabled,onCheckedChange={update(row.copy(preferred=it))});Text("Preferred "+label.lowercase())}
        }else Text("Advanced imported $label — preserved, read-only",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
    }
    TextButton(enabled=enabled&&current.count{it.source==null}<40,onClick={onChange(current+LabeledValue())}){GcGlyph(R.drawable.gc_plus,null,Modifier.size(18.dp));Spacer(Modifier.width(6.dp));Text("Add $addLabel")}
}
