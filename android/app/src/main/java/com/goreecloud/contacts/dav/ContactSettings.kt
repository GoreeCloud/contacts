package com.goreecloud.contacts.dav

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics

data class ContactSettings(val theme:String="system",val sort:String="name",val showPhotos:Boolean=true,val showSecondary:Boolean=true,val compactDirectory:Boolean=false){
    companion object{
        fun theme(value:String)=value.takeIf{it in setOf("system","light","dark")} ?:"system"
        fun sort(value:String)=value.takeIf{it in setOf("name","reverse","org")} ?:"name"
        fun dark(mode:String,system:Boolean)=when(theme(mode)){"light"->false;"dark"->true;else->system}
    }
}
private val LocalContactSettings=staticCompositionLocalOf{ContactSettings()}
object ContactPreferences{
    val current:ContactSettings @Composable get()=LocalContactSettings.current
    @Composable fun Provide(settings:ContactSettings,content:@Composable ()->Unit){
        CompositionLocalProvider(LocalContactSettings provides settings,content=content)
    }
}
@Composable internal fun SettingsScreen(settings:ContactSettings,onSettings:(ContactSettings)->Unit,blockCapture:Boolean,onCapture:(Boolean)->Unit,
    username:String,bookName:String,bookAvailable:Boolean,busy:Boolean,readStatus:String,autoRefresh:Boolean,onAutoRefresh:(Boolean)->Unit,onBack:()->Unit,onRefresh:()->Unit,onCreateBook:()->Unit,
    onImport:()->Unit,onBulk:()->Unit,onExport:()->Unit,onBackup:()->Unit,onRecover:()->Unit,onOfflineSave:()->Unit,onOfflineRemove:()->Unit,offlinePresent:Boolean,onDuplicates:()->Unit,onTrash:()->Unit,onSignOut:()->Unit){
    Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
            IconButton(onClick=onBack,enabled=!busy){GcGlyph(R.drawable.gc_arrow_left,"Back")}
            Text("Settings",style=MaterialTheme.typography.headlineSmall)
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(16.dp)){
            SettingGroup("Account and address books"){
                SettingInfo("Signed in as",username)
                SettingInfo("Server","radicale.goreecloud.com")
                SettingInfo("Selected address book",bookName.ifBlank{"None selected"})
                SettingInfo("Directory read status",readStatus)
                SettingToggle("Automatic directory refresh","Every 60 seconds while viewing an idle directory; pauses on errors. This session only.",autoRefresh,!busy,onAutoRefresh)
                SettingAction("Refresh address books","Read the latest server data",R.drawable.gc_sync,!busy,onRefresh)
                SettingAction("Create address book","Add a new collection",R.drawable.gc_plus,!busy,onCreateBook)
            }
            SettingGroup("Appearance and directory"){
                SettingChoice("Theme",settings.theme,listOf("system" to "Follow system","light" to "Light","dark" to "Dark"),!busy){onSettings(settings.copy(theme=it))}
                SettingChoice("Default sort",settings.sort,listOf("name" to "Name A–Z","reverse" to "Name Z–A","org" to "Organization"),!busy){onSettings(settings.copy(sort=it))}
                SettingToggle("Show contact photos","Use initials when turned off",settings.showPhotos,!busy){onSettings(settings.copy(showPhotos=it))}
                SettingToggle("Show contact details in list","Display phone, email or organization beneath names",settings.showSecondary,!busy){onSettings(settings.copy(showSecondary=it))}
                SettingToggle("Compact directory","Show more contacts while keeping accessible touch targets",settings.compactDirectory,!busy){onSettings(settings.copy(compactDirectory=it))}
                SettingAction("Review possible duplicates","Compare matching phone or email values; no automatic merge",R.drawable.gc_users,bookAvailable&&!busy,onDuplicates)
            }
            SettingGroup("Recovery"){
                SettingAction("Trash","Restore contacts or explicitly delete them permanently",R.drawable.gc_folder,bookAvailable&&!busy,onTrash)
            }
            SettingGroup("Import and export"){
                SettingAction("Import a contact","Choose one vCard",R.drawable.gc_upload,bookAvailable&&!busy,onImport)
                SettingAction("Import multiple contacts","Up to 50 individual vCards",R.drawable.gc_upload,bookAvailable&&!busy,onBulk)
                SettingAction("Encrypted backup","Save a passphrase-protected address book",R.drawable.gc_shield,bookAvailable&&!busy,onBackup)
                SettingAction("Recover from encrypted backup","Preview missing contacts and eligible groups",R.drawable.gc_upload,bookAvailable&&!busy,onRecover)
                SettingAction("Export address book","Save an unencrypted vCard backup",R.drawable.gc_download,bookAvailable&&!busy,onExport)
            }
            SettingGroup("GoreeShield privacy"){
                SettingToggle("Allow screenshots","Sign-in is always protected",!blockCapture,!busy){onCapture(!it)}
                Text("Screen captures may contain private contact information. Device policies can still restrict capture.",Modifier.padding(horizontal=14.dp,vertical=8.dp),style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                SettingInfo("Credentials","Session only; no saved password")
                SettingInfo("Offline directory",if(offlinePresent)"Encrypted local copy exists. Not synchronized." else "Disabled; no saved contacts.")
                SettingAction("Save encrypted offline directory","Save active names, organizations, phone and email only",R.drawable.gc_shield,bookAvailable&&!busy&&!offlinePresent,onOfflineSave)
                SettingAction("Remove offline directory","Delete the local encrypted copy, not Radicale contacts",R.drawable.gc_folder,offlinePresent&&!busy,onOfflineRemove)
                SettingInfo("Preferences","Stored locally on this device")
            }
            SettingGroup("About"){
                SettingInfo("GoreeCloud Contacts",BuildConfig.VERSION_NAME+" · Build "+BuildConfig.VERSION_CODE+" · Development preview")
                SettingInfo("Storage","Radicale · CardDAV")
                SettingInfo("Privacy","No analytics or automatic device-contact uploads")
            }
            var confirm by remember{mutableStateOf(false)}
            OutlinedButton(onClick={confirm=true},enabled=!busy,modifier=Modifier.fillMaxWidth()){Text("Sign out")}
            if(confirm)Text("Sign out from this session? Your contacts remain in Radicale. Any opted-in offline directory remains encrypted on this device until you remove it.",style=MaterialTheme.typography.bodyMedium)
            if(confirm)Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                Button(onClick={confirm=false;onSignOut()},enabled=!busy){Text("Confirm sign out")}
                TextButton(onClick={confirm=false}){Text("Cancel")}
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}
@Composable private fun SettingGroup(title:String,content:@Composable ColumnScope.()->Unit){
    Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
        Text(title,Modifier.padding(horizontal=8.dp),style=MaterialTheme.typography.titleSmall,color=MaterialTheme.colorScheme.primary)
        Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(22.dp),color=MaterialTheme.colorScheme.surface){
            Column(Modifier.padding(vertical=4.dp),content=content)
        }
    }
}
@Composable private fun SettingInfo(title:String,subtitle:String){
    Column(Modifier.fillMaxWidth().padding(horizontal=14.dp,vertical=10.dp)){
        Text(title,style=MaterialTheme.typography.titleSmall)
        Text(subtitle,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
@Composable private fun SettingAction(title:String,subtitle:String,icon:Int,enabled:Boolean,onClick:()->Unit){
    Row(Modifier.fillMaxWidth().clickable(enabled=enabled,onClick=onClick).padding(14.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
        GcGlyph(icon,null)
        Column(Modifier.weight(1f)){
            Text(title,style=MaterialTheme.typography.titleSmall,color=if(enabled)MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
            Text(subtitle,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
        }
        GcGlyph(R.drawable.gc_chevron_right,null,Modifier.size(18.dp))
    }
}
@Composable private fun SettingToggle(title:String,subtitle:String,checked:Boolean,enabled:Boolean,onChange:(Boolean)->Unit){
    Row(Modifier.fillMaxWidth().padding(horizontal=14.dp,vertical=8.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
        Column(Modifier.weight(1f)){Text(title,style=MaterialTheme.typography.titleSmall);Text(subtitle,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}
        Switch(checked=checked,onCheckedChange=onChange,enabled=enabled,modifier=Modifier.semantics{contentDescription=title})
    }
}
@Composable private fun SettingChoice(title:String,value:String,options:List<Pair<String,String>>,enabled:Boolean,onChange:(String)->Unit){
    var open by remember{mutableStateOf(false)}
    Box{
        SettingAction(title,options.firstOrNull{it.first==value}?.second?:options.first().second,R.drawable.gc_chevron_down,enabled){open=true}
        DropdownMenu(expanded=open,onDismissRequest={open=false}){
            options.forEach{(id,label)->DropdownMenuItem(text={Text(label)},trailingIcon={if(value==id)GcGlyph(R.drawable.gc_check,"Selected")},onClick={open=false;onChange(id)})}
        }
    }
}
