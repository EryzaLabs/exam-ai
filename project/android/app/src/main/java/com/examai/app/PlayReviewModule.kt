package com.examai.app

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.play.core.review.ReviewManagerFactory

/**
 * Native Google Play In-App Review bridge using official com.google.android.play:review-ktx.
 */
class PlayReviewModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "PlayReview"

  @ReactMethod
  fun requestInAppReview(promise: Promise) {
    val activity = reactContext.currentActivity ?: return promise.reject("NO_ACTIVITY", "Current activity unavailable")
    val manager = ReviewManagerFactory.create(reactContext)
    manager.requestReviewFlow()
      .addOnCompleteListener { task ->
        if (task.isSuccessful) {
          val reviewInfo = task.result
          manager.launchReviewFlow(activity, reviewInfo)
            .addOnCompleteListener {
              promise.resolve(true)
            }
        } else {
          promise.reject("PLAY_REVIEW_REQUEST_FAILED", task.exception?.message ?: "Review flow unavailable", task.exception)
        }
      }
  }
}
