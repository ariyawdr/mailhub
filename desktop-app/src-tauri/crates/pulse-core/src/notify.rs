use crate::protocol::EmailMessage;

pub fn xml_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

/// Builds a Windows 10/11 Toast Notification XML payload with interactive action buttons:
/// Mark as Read, Archive, Delete, and Open in Browser.
pub fn build_windows_toast_xml(msg: &EmailMessage) -> String {
    let sender = xml_escape(&msg.author.name);
    let subject = xml_escape(&msg.subject);
    let snippet = xml_escape(&msg.snippet);
    let account = xml_escape(&msg.account_email);
    let enc_id = url_arg_escape(&msg.thread_id);
    let enc_acc = url_arg_escape(&msg.account_email);
    let launch = xml_escape(&format!(
        "action=open_thread&amp;account={enc_acc}&amp;index={}&amp;thread={enc_id}",
        msg.account_index
    ));

    format!(
        r#"<toast launch="{launch}" activationType="protocol">
  <visual>
    <binding template="ToastGeneric">
      <text>{sender}</text>
      <text>{subject}</text>
      <text>{snippet}</text>
      <text placement="attribution">{account} (u/{index})</text>
    </binding>
  </visual>
  <actions>
    <action content="Mark Read" arguments="action=mark_read&amp;account={enc_acc}&amp;index={index}&amp;thread={enc_id}" activationType="background"/>
    <action content="Archive" arguments="action=archive&amp;account={enc_acc}&amp;index={index}&amp;thread={enc_id}" activationType="background"/>
    <action content="Delete" arguments="action=delete&amp;account={enc_acc}&amp;index={index}&amp;thread={enc_id}" activationType="background"/>
    <action content="Open" arguments="action=open_thread&amp;account={enc_acc}&amp;index={index}&amp;thread={enc_id}" activationType="foreground"/>
  </actions>
</toast>"#,
        index = msg.account_index
    )
}

fn url_arg_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'@' => out.push(b as char),
            _ => {
                use std::fmt::Write;
                let _ = write!(&mut out, "%{b:02X}");
            }
        }
    }
    out
}

#[derive(Debug, PartialEq, Eq)]
pub struct ToastActionArgs {
    pub action: String,
    pub account_email: String,
    pub account_index: u32,
    pub thread_id: String,
}

pub fn parse_toast_action_args(raw: &str) -> Option<ToastActionArgs> {
    let cleaned = raw.trim().replace("&amp;", "&");
    let mut action = None;
    let mut account_email = None;
    let mut account_index = 0u32;
    let mut thread_id = None;

    for pair in cleaned.split('&') {
        let mut iter = pair.splitn(2, '=');
        let key = iter.next()?;
        let val = iter.next().unwrap_or("");
        match key {
            "action" => action = Some(val.to_string()),
            "account" => account_email = Some(val.replace("%40", "@")),
            "index" => account_index = val.parse::<u32>().unwrap_or(0),
            "thread" => thread_id = Some(val.to_string()),
            _ => {}
        }
    }

    Some(ToastActionArgs {
        action: action?,
        account_email: account_email?,
        account_index,
        thread_id: thread_id?,
    })
}
