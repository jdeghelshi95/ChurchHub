/** What kind of device and browser this is, for advice that fits it. */
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
// iPads ask for the desktop site and say they're a Mac; a touch screen gives them away.
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);

export const platform = {
  ios,
  android,
  windows: /Windows/.test(ua),
  mac: !ios && /Macintosh/.test(ua),
  /** A phone or tablet, which can't use a computer printer driver. */
  mobile: ios || android || /Mobi/.test(ua),
  /** Chrome and Edge can talk to a USB printer directly. Safari, Firefox and every iPhone or iPad browser can't. */
  usb: typeof navigator !== 'undefined' && !!(navigator as Navigator).usb,
};
