package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test

class ContactSettingsTest{
 @Test fun themeSelectionAndFallback(){
   assertEquals("system",ContactSettings.theme("unknown"))
   assertTrue(ContactSettings.dark("system",true))
   assertFalse(ContactSettings.dark("system",false))
   assertTrue(ContactSettings.dark("dark",false))
   assertFalse(ContactSettings.dark("light",true))
 }
 @Test fun directoryDefaultsAndValidation(){
   val s=ContactSettings()
   assertEquals("name",s.sort)
   assertTrue(s.showPhotos)
   assertTrue(s.showSecondary)
   assertFalse(s.compactDirectory)
   assertTrue(s.copy(compactDirectory=true).compactDirectory)
   assertEquals("name",ContactSettings.sort("unknown"))
   assertEquals("org",ContactSettings.sort("org"))
   assertFalse(s.copy(showSecondary=false).showSecondary)
 }
}
