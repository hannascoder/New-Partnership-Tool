/* Google Apps Script for the mail box that receives the forwarded UN Video mails (R4b, docs/RELEASES_PLAN.md).
   Every few minutes it takes new mails with the label "UN-Video" and sends each one (raw .eml) to the Partner Finder,
   then moves it to the label "UN-Video-sent". Secrets are NOT in this file: set them under Project settings > Script properties:
     URL            https://<your site>/api/releases/ingest
     CF_CLIENT_ID   Cloudflare Access service token: Client ID
     CF_CLIENT_SECRET   ... Client Secret */
function forward() {
  var p = PropertiesService.getScriptProperties();
  var sent = GmailApp.getUserLabelByName("UN-Video-sent") || GmailApp.createLabel("UN-Video-sent");
  var todo = GmailApp.getUserLabelByName("UN-Video");
  if (!todo) return;
  todo.getThreads(0, 20).forEach(function (t) {
    var ok = true;
    t.getMessages().forEach(function (m) {
      var r = UrlFetchApp.fetch(p.getProperty("URL"), {
        method: "post", contentType: "message/rfc822", payload: m.getRawContent(), muteHttpExceptions: true,
        headers: { "CF-Access-Client-Id": p.getProperty("CF_CLIENT_ID"), "CF-Access-Client-Secret": p.getProperty("CF_CLIENT_SECRET") }
      });
      if (r.getResponseCode() !== 200) ok = false;
    });
    if (ok) { t.addLabel(sent); t.removeLabel(todo); }
  });
}
