package com.goreecloud.contacts.dav

import androidx.compose.foundation.clickable
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.draw.clip
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable internal fun GcGlyph(resource:Int,label:String?,modifier:Modifier=Modifier.size(24.dp)){
    Icon(painterResource(resource),contentDescription=label,modifier=modifier)
}

@Composable internal fun DirectoryAvatar(card:Card,modifier:Modifier=Modifier.size(44.dp),large:Boolean=false){
    val showPhotos=ContactPreferences.current.showPhotos
    Surface(modifier,shape=CircleShape,color=MaterialTheme.colorScheme.primaryContainer,contentColor=MaterialTheme.colorScheme.onPrimaryContainer){
        Box(contentAlignment=Alignment.Center){
            val photo by produceState<android.graphics.Bitmap?>(null,card.raw,card.photoEdit,card.group,showPhotos){
                value=null
                if(!card.group&&showPhotos)value=withContext(Dispatchers.Default){
                    val embedded=if(card.photoEdit==null)PhotoProperty.fromRaw(card.raw) else PhotoProperty.Embedded("image/jpeg",card.photoEdit)
                    embedded?.let(ContactPhoto::decode)
                }
            }
            if(showPhotos&&photo!=null)Image(photo!!.asImageBitmap(),contentDescription=null,modifier=Modifier.fillMaxSize().clip(CircleShape),contentScale=ContentScale.Crop)
            else if(card.group)GcGlyph(R.drawable.gc_users,null,Modifier.size(if(large)44.dp else 24.dp))
            else Text(ContactPresentation.initials(card.name),style=if(large)MaterialTheme.typography.headlineLarge else MaterialTheme.typography.titleMedium)
        }
    }
}

/** WAITS: a change is held up. LOOK: a person has to look at it. */
enum class Mark{WAITS,LOOK}
@Composable internal fun ContactListRow(card:Card,enabled:Boolean,mark:Mark?=null,onClick:()->Unit){
    val compact=ContactPreferences.current.compactDirectory
    Surface(shape=RoundedCornerShape(16.dp),modifier=Modifier.fillMaxWidth().padding(vertical=2.dp).clickable(enabled=enabled,onClick=onClick),color=MaterialTheme.colorScheme.surface){
        Row(Modifier.fillMaxWidth().padding(horizontal=12.dp,vertical=if(compact)4.dp else 10.dp).heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(if(compact)8.dp else 12.dp)){
            DirectoryAvatar(card,Modifier.size(if(compact)36.dp else 44.dp))
            Column(Modifier.weight(1f)){
                Text(card.name.ifBlank{"Unnamed contact"},style=MaterialTheme.typography.titleMedium,maxLines=1,overflow=TextOverflow.Ellipsis)
                if(ContactPreferences.current.showSecondary)Text(ContactPresentation.primaryLine(card),style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant,maxLines=1,overflow=TextOverflow.Ellipsis)
            }
            when(mark){Mark.WAITS->Icon(painterResource(R.drawable.kl_arrow_up),"Waits to be sent",Modifier.size(20.dp),tint=MaterialTheme.colorScheme.primary);Mark.LOOK->Icon(painterResource(R.drawable.kl_alert),"Needs a look",Modifier.size(20.dp),tint=bookColors.alertInk);null->{}}
            if(card.favorite&&!card.group)Text("★",modifier=Modifier.semantics{contentDescription="Favorite"},color=MaterialTheme.colorScheme.primary,style=MaterialTheme.typography.titleLarge)
            GcGlyph(R.drawable.gc_chevron_right,null,Modifier.size(18.dp))
        }
    }
}

@Composable internal fun ContactProfile(told:Told?,readOnly:Boolean,card:Card,groups:List<Card>,contacts:List<Card>,busy:Boolean,onBack:()->Unit,onEdit:()->Unit,onShare:()->Unit,onDelete:()->Unit,onCopy:()->Unit,onCombine:()->Unit,onRestore:()->Unit,onFavorite:()->Unit,onArchive:()->Unit,onMember:(Card)->Unit,onGroup:(Card)->Unit,onAction:(String,String)->Unit,canShare:Boolean){
    var more by remember(card.href){mutableStateOf(false)}
    Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
            IconButton(onClick=onBack,enabled=!busy){GcGlyph(R.drawable.gc_arrow_left,"Back to directory")}
            Text(if(card.group)"Group" else "Contact",style=MaterialTheme.typography.titleLarge,modifier=Modifier.weight(1f))
            if(!card.trashed&&!readOnly)IconButton(onClick=onEdit,enabled=!busy){GcGlyph(R.drawable.gc_edit,"Edit")}
            Box{
                if(!readOnly)IconButton(onClick={more=true},enabled=!busy){GcGlyph(R.drawable.gc_more,"More contact actions")}
                DropdownMenu(expanded=more,onDismissRequest={more=false}){
                    if(!card.group&&!card.trashed){
                        DropdownMenuItem(text={Text(if(card.favorite)"Remove from favorites" else "Add to favorites")},onClick={more=false;onFavorite()})
                        DropdownMenuItem(text={Text(if(card.archived)"Restore contact" else "Archive contact")},onClick={more=false;onArchive()})
                        if(ContactTransfer.eligible(card)){
                            DropdownMenuItem(text={Text("Duplicate contact fields")},onClick={more=false;onCopy()})
                            DropdownMenuItem(text={Text("Combine contact methods")},onClick={more=false;onCombine()})
                        }
                        DropdownMenuItem(text={Text("Share selected fields")},enabled=canShare,onClick={more=false;onShare()})
                    }
                    if(card.trashed)DropdownMenuItem(text={Text("Restore from Trash")},onClick={more=false;onRestore()})
                    DropdownMenuItem(text={Text(if(card.group||card.trashed)"Delete permanently" else "Move to Trash",color=MaterialTheme.colorScheme.error)},onClick={more=false;onDelete()})
                }
            }
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
            if(told!=null)Strip(told)
            if(readOnly)Text("This address book is read only for you.",Modifier.padding(horizontal=8.dp),style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
            Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(28.dp),color=MaterialTheme.colorScheme.surfaceVariant){
                Column(Modifier.fillMaxWidth().padding(20.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(8.dp)){
                    DirectoryAvatar(card,Modifier.size(100.dp),large=true)
                    Text(card.name.ifBlank{"Unnamed contact"},style=MaterialTheme.typography.headlineMedium,textAlign=TextAlign.Center)
                    val description=if(card.group)"${card.members.size} members" else listOf(card.title,card.org).filter{it.isNotBlank()}.joinToString(" · ")
                    if(description.isNotBlank())Text(description,style=MaterialTheme.typography.bodyMedium,textAlign=TextAlign.Center,color=MaterialTheme.colorScheme.onSurfaceVariant)
                    if(card.trashed)Text("In Trash",style=MaterialTheme.typography.labelLarge,color=MaterialTheme.colorScheme.error)
                    else if(card.archived)Text("Archived",style=MaterialTheme.typography.labelLarge,color=MaterialTheme.colorScheme.primary)
                    if(card.trashed){Button(onClick=onRestore,enabled=!busy&&!readOnly){Text("Restore from Trash")}}else if(!card.group){
                        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                            FilledTonalButton(onClick=onFavorite,enabled=!busy&&!readOnly,modifier=Modifier.weight(1f)){Text(if(card.favorite)"★ Favorited" else "☆ Favorite")}
                            FilledTonalButton(onClick=onShare,enabled=!busy&&canShare,modifier=Modifier.weight(1f)){GcGlyph(R.drawable.gc_share,null,Modifier.size(18.dp));Spacer(Modifier.width(6.dp));Text("Share")}
                        }
                    }
                }
            }
            if(card.group){
                ProfileSection("Members"){
                    val members=contacts.filter{it.uid in card.members&&!it.trashed}
                    val hidden=contacts.count{it.uid in card.members&&it.trashed}
                    if(hidden>0)Text("$hidden member(s) in Trash; references retained.",style=MaterialTheme.typography.bodySmall)
                    if(members.isEmpty())Text("No available members")
                    members.forEach{member->ContactListRow(member,enabled=!busy,onClick={onMember(member)})}
                    val unresolved=card.members.toSet()-contacts.map{it.uid}.toSet()
                    if(unresolved.isNotEmpty())Text("${unresolved.size} unresolved member references retained",style=MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick={onGroup(card)},enabled=!busy,modifier=Modifier.fillMaxWidth()){Text("View group directory")}
                }
            }else{
                ProfileSection("Contact information"){
                    if(card.phone.none{it.isNotBlank()}&&card.email.none{it.isNotBlank()})Text("No phone or email added",color=MaterialTheme.colorScheme.onSurfaceVariant)
                    LabeledValues.rows(card,"TEL").filter{it.value.isNotBlank()}.forEach{row->
                        val value=row.value
                        ProfileValue(if(row.editable&&row.type.isNotEmpty())LabeledValues.label(row.type)+" phone" else "Phone",value)
                        if(row.preferred)Text("Preferred",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.primary)
                        val valid=ContactPresentation.dialNumber(value)!=null
                        if(valid&&!card.trashed)Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                            OutlinedButton(onClick={onAction("call",value)},enabled=!busy){Text("Call")}
                            OutlinedButton(onClick={onAction("sms",value)},enabled=!busy){Text("Message")}
                        }
                    }
                    LabeledValues.rows(card,"EMAIL").filter{it.value.isNotBlank()}.forEach{row->
                        val value=row.value
                        ProfileValue(if(row.editable&&row.type.isNotEmpty())LabeledValues.label(row.type)+" email" else "Email",value)
                        if(row.preferred)Text("Preferred",style=MaterialTheme.typography.labelSmall,color=MaterialTheme.colorScheme.primary)
                        if(!card.trashed&&ContactPresentation.emailAddress(value)!=null)OutlinedButton(onClick={onAction("email",value)},enabled=!busy){Text("Compose email")}
                    }
                    if(!card.trashed&&(card.phone.any{ContactPresentation.dialNumber(it)!=null}||card.email.any{ContactPresentation.emailAddress(it)!=null}))Text("Opens a chosen device app. Nothing is sent automatically.",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if(listOf(card.nickname,card.title,card.org,card.birthday,card.anniversary).any{it.isNotBlank()}||card.websites.any{it.isNotBlank()}){
                    ProfileSection("Profile"){
                        ProfileValue("Nickname",card.nickname);ProfileValue("Job title",card.title);ProfileValue("Organization",card.org)
                        ProfileValue("Birthday",card.birthday);ProfileValue("Anniversary",card.anniversary)
                        card.websites.forEach{ProfileValue("Website",it)}
                    }
                }
                if(card.addresses.isNotEmpty()||card.unsupportedAddresses>0)ProfileSection("Addresses"){
                    card.addresses.forEach{a->ProfileValue(a.type.ifBlank{"Address"},a.parts.filter{it.isNotBlank()}.joinToString("\n"))}
                    if(card.unsupportedAddresses>0)Text("${card.unsupportedAddresses} advanced imported addresses retained",style=MaterialTheme.typography.bodySmall)
                }
                if(card.relationships.isNotEmpty()||card.unsupportedRelationships>0)ProfileSection("Relationships"){
                    card.relationships.forEach{r->ProfileValue(r.type,r.name)}
                    if(card.unsupportedRelationships>0)Text("${card.unsupportedRelationships} advanced imported relationships retained",style=MaterialTheme.typography.bodySmall)
                }
                val membership=groups.filter{card.uid in it.members}
                if(membership.isNotEmpty())ProfileSection("Groups"){
                    membership.forEach{g->ContactListRow(g,enabled=!busy,onClick={onGroup(g)})}
                }
                if(card.note.isNotBlank())ProfileSection("Private notes"){Text(card.note)}
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable private fun ProfileSection(title:String,content:@Composable ColumnScope.()->Unit){
    Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(24.dp),color=MaterialTheme.colorScheme.surface){
        Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
            Text(title,style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.primary)
            content()
        }
    }
}
@Composable private fun ProfileValue(label:String,value:String){
    if(value.isNotBlank())Column{
        Text(label,style=MaterialTheme.typography.labelMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value,style=MaterialTheme.typography.bodyLarge)
    }
}
