package com.alfarhan.stores;
import android.Manifest;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.*;
import android.widget.*;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.graphics.Color;

public class MainActivity extends Activity {
  private WebView web; private Uri base; private GeolocationPermissions.Callback geo; private String geoOrigin; private ValueCallback<Uri[]> fileCallback;
  private boolean same(Uri u){return "https".equalsIgnoreCase(u.getScheme()) && base.getHost().equalsIgnoreCase(u.getHost()) && base.getPort()==u.getPort();}
  @Override public void onCreate(Bundle b){super.onCreate(b);base=Uri.parse(BuildConfig.STORE_URL);if("example.invalid".equals(base.getHost())){TextView t=new TextView(this);t.setText("يجب تحديد رابط HTTPS الفعلي للمتجر أثناء بناء التطبيق.");t.setPadding(32,80,32,32);setContentView(t);return;}
    web=new WebView(this);web.setBackgroundColor(Color.WHITE);setContentView(web);web.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setGeolocationEnabled(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
    web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){Uri u=r.getUrl();if(same(u))return false;String scheme=u.getScheme();if("https".equals(scheme)||"mailto".equals(scheme)||"tel".equals(scheme)){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){Toast.makeText(MainActivity.this,"تعذر فتح الرابط",Toast.LENGTH_SHORT).show();}}return true;}});
    web.setWebChromeClient(new WebChromeClient(){@Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback callback){if(!same(Uri.parse(origin))){callback.invoke(origin,false,false);return;}if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED){callback.invoke(origin,true,false);return;}geo=callback;geoOrigin=origin;requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},11);}
      @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=cb;Intent pick=new Intent(Intent.ACTION_GET_CONTENT);pick.setType("image/*");pick.addCategory(Intent.CATEGORY_OPENABLE);try{startActivityForResult(pick,12);return true;}catch(Exception e){fileCallback.onReceiveValue(null);fileCallback=null;return true;}}
    });web.loadUrl(BuildConfig.STORE_URL);
  }
  @Override public void onRequestPermissionsResult(int request,String[] p,int[] g){super.onRequestPermissionsResult(request,p,g);if(request==11&&geo!=null){boolean allow=checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;geo.invoke(geoOrigin,allow,false);geo=null;}}
  @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==12&&fileCallback!=null){fileCallback.onReceiveValue(result==RESULT_OK&&data!=null&&data.getData()!=null?new Uri[]{data.getData()}:null);fileCallback=null;}}
  @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
}
