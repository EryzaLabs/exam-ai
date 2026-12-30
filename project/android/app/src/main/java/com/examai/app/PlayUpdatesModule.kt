package com.examai.app

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * Native Google Play In-App Updates bridge using official com.google.android.play:app-update-ktx.
 */
class PlayUpdatesModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val UPDATE_REQUEST_CODE = 47291
  private val appUpdateManager: AppUpdateManager by lazy {
    AppUpdateManagerFactory.create(reactContext)
  }

  private val installStateListener = InstallStateUpdatedListener { state ->
    val map = Arguments.createMap().apply {
      putInt("installStatus", state.installStatus())
      putDouble("bytesDownloaded", state.bytesDownloaded().toDouble())
      putDouble("totalBytesToDownload", state.totalBytesToDownload().toDouble())
      putBoolean("downloaded", state.installStatus() == InstallStatus.DOWNLOADED)
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("PlayUpdateInstallState", map)
  }

  private val activityListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode == UPDATE_REQUEST_CODE) {
        val map = Arguments.createMap().apply {
          putInt("resultCode", resultCode)
          putBoolean("cancelled", resultCode == Activity.RESULT_CANCELED)
        }
        reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("PlayUpdateActivityResult", map)
      }
    }
  }

  init {
    reactContext.addActivityEventListener(activityListener)
    try {
      appUpdateManager.registerListener(installStateListener)
    } catch (_: Exception) {
    }
  }

  override fun getName(): String = "PlayUpdates"

  @ReactMethod
  fun checkUpdateAvailability(promise: Promise) {
    appUpdateManager.appUpdateInfo
      .addOnSuccessListener { info ->
        val map = Arguments.createMap().apply {
          putInt("availability", info.updateAvailability())
          putBoolean("updateAvailable", info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE)
          putBoolean("developerTriggeredInProgress", info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
          putBoolean("flexibleAllowed", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE))
          putBoolean("immediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))
          putInt("availableVersionCode", info.availableVersionCode())
          putInt("installStatus", info.installStatus())
          putBoolean("downloaded", info.installStatus() == InstallStatus.DOWNLOADED)
        }
        promise.resolve(map)
      }
      .addOnFailureListener { e ->
        promise.reject("PLAY_UPDATE_CHECK_FAILED", e.message, e)
      }
  }

  @ReactMethod
  fun startFlexibleUpdate(promise: Promise) {
    val activity = reactContext.currentActivity ?: return promise.reject("NO_ACTIVITY", "Current activity unavailable")
    appUpdateManager.appUpdateInfo
      .addOnSuccessListener { info ->
        if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
          info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
        ) {
          val opts = AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build()
          val started = appUpdateManager.startUpdateFlowForResult(info, activity, opts, UPDATE_REQUEST_CODE)
          promise.resolve(started)
        } else {
          promise.resolve(false)
        }
      }
      .addOnFailureListener { e ->
        promise.reject("PLAY_FLEXIBLE_UPDATE_FAILED", e.message, e)
      }
  }

  @ReactMethod
  fun startImmediateUpdate(promise: Promise) {
    val activity = reactContext.currentActivity ?: return promise.reject("NO_ACTIVITY", "Current activity unavailable")
    appUpdateManager.appUpdateInfo
      .addOnSuccessListener { info ->
        val eligible = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE ||
          info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
        if (eligible && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
          val opts = AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build()
          val started = appUpdateManager.startUpdateFlowForResult(info, activity, opts, UPDATE_REQUEST_CODE)
          promise.resolve(started)
        } else {
          promise.resolve(false)
        }
      }
      .addOnFailureListener { e ->
        promise.reject("PLAY_IMMEDIATE_UPDATE_FAILED", e.message, e)
      }
  }

  @ReactMethod
  fun completeFlexibleUpdate(promise: Promise) {
    try {
      appUpdateManager.completeUpdate()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("PLAY_COMPLETE_UPDATE_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun addListener(_eventName: String) {}

  @ReactMethod
  fun removeListeners(_count: Int) {}
}
