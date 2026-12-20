//! Forward an interactive desktop save to the process that owns the writer lock.
//! The rendezvous is per-user, outside the workspace (including backups).
use super::*;
use std::{
    io::{Read, Write},
    net::TcpStream,
    time::Duration,
};
fn descriptor(root: &Path) -> Result<std::path::PathBuf> {
    let user = std::env::var_os(if cfg!(windows) {
        "LOCALAPPDATA"
    } else {
        "HOME"
    })
    .ok_or("Missing home directory")?;
    let dir = directory(Path::new(&user), ".noted-study")?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o700)).map_err(err)?;
    }
    let key = digest(
        root.canonicalize()
            .map_err(err)?
            .to_string_lossy()
            .as_bytes(),
    );
    Ok(dir.join(format!("{key}.ipc")))
}
fn timeout(s: &TcpStream, seconds: u64) -> Result<()> {
    let t = Some(Duration::from_secs(seconds));
    s.set_read_timeout(t).map_err(err)?;
    s.set_write_timeout(t).map_err(err)
}
fn send(s: &mut TcpStream, v: &Value) -> Result<()> {
    let b = serde_json::to_vec(v).map_err(err)?;
    s.write_all(&(b.len() as u32).to_be_bytes()).map_err(err)?;
    s.write_all(&b).map_err(err)
}
fn receive(s: &mut TcpStream) -> Result<Value> {
    let mut len = [0; 4];
    s.read_exact(&mut len).map_err(err)?;
    let len = u32::from_be_bytes(len) as usize;
    if !(2..=9437184).contains(&len) {
        return Err("Invalid message length".into());
    }
    let mut bytes = vec![0; len];
    s.read_exact(&mut bytes).map_err(err)?;
    serde_json::from_slice(&bytes).map_err(err)
}
pub fn request(root: &Path, name: &str, args: &Value) -> Result<Value> {
    let b = read(&descriptor(root)?, 1024).map_err(|_| {
        "Workspace busy. Open the updated Noted desktop or close the existing instance, then retry."
    })?;
    let d: Value = serde_json::from_slice(&b).map_err(err)?;
    let port = u16::try_from(d["port"].as_u64().ok_or("Invalid local port")?).map_err(err)?;
    let mut s = TcpStream::connect((std::net::Ipv4Addr::LOCALHOST, port)).map_err(|_| {
        "Noted is busy. Open the updated desktop or close the older version and retry."
    })?;
    timeout(&s, 3)?;
    let nonce = Uuid::new_v4().to_string();
    send(&mut s, &json!({"nonce":nonce}))?;
    let hello = receive(&mut s)?;
    let key = field(&d, "key")?;
    if hello["proof"] != digest(format!("server:{nonce}:{key}").as_bytes()) {
        return Err("Unverified desktop".into());
    }
    let challenge = field(&hello, "challenge")?;
    send(
        &mut s,
        &json!({"proof":digest(format!("client:{challenge}:{key}").as_bytes()),"name":name,"args":args}),
    )?;
    timeout(&s, 20)?;
    let result = receive(&mut s)?;
    if let Some(msg) = result["error"].as_str() {
        Err(msg.into())
    } else {
        Ok(result["ok"].clone())
    }
}

#[cfg(any(feature = "desktop", test))]
pub fn listen(
    root: &Path,
    handle: impl Fn(String, Value) -> Result<Value> + Send + 'static,
) -> Result<u16> {
    let listener = std::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).map_err(err)?;
    let key = Uuid::new_v4().to_string();
    let port = listener.local_addr().map_err(err)?.port();
    atomic_write(
        &descriptor(root)?,
        &serde_json::to_vec(&json!({"key":key,"port":port})).map_err(err)?,
    )?;
    std::thread::spawn(move || {
        for mut s in listener.incoming().flatten() {
            let _ = (|| -> Result<()> {
                timeout(&s, 2)?;
                let init = receive(&mut s)?;
                let nonce = field(&init, "nonce")?;
                valid_id(nonce)?;
                let challenge = Uuid::new_v4().to_string();
                send(
                    &mut s,
                    &json!({"proof":digest(format!("server:{nonce}:{key}").as_bytes()),"challenge":challenge}),
                )?;
                let op = receive(&mut s)?;
                if op["proof"] != digest(format!("client:{challenge}:{key}").as_bytes()) {
                    return Err("Invalid connection".into());
                }
                let result = match handle(field(&op, "name")?.to_string(), op["args"].clone()) {
                    Ok(v) => json!({"ok":v}),
                    Err(e) => json!({"error":e}),
                };
                send(&mut s, &result)
            })();
        }
    });
    Ok(port)
}

#[test]
fn desktop_worker_uses_live_store_and_rechecks_permissions() {
    let tmp = tempfile::tempdir().unwrap();
    let mut s = Store::open(tmp.path()).unwrap();
    let f = s.create_folder("Science".into(), None).unwrap().id;
    s.set_agent_access(super::super::Access {
        enabled: true,
        allow_hosted: false,
        folder_ids: vec![f.clone()],
    })
    .unwrap();
    let s = std::sync::Arc::new(std::sync::Mutex::new(s));
    let worker = std::sync::Arc::downgrade(&s);
    listen(tmp.path(), move |name, args| {
        commit(&mut worker.upgrade().unwrap().lock().unwrap(), &name, &args)
    })
    .unwrap();
    let id = Uuid::new_v4().to_string();
    let a = json!({"approved":true,"title":"Lecture","id":id,"folderId":f,"append":"Newton","sources":[]});
    call(tmp.path(), "study_save", &a).unwrap();
    assert_eq!(s.lock().unwrap().load_note(&id).unwrap().title, "Lecture");
    s.lock()
        .unwrap()
        .set_agent_access(super::super::Access::default())
        .unwrap();
    assert!(request(tmp.path(), "study_save", &a).is_err());
    let _ = fs::remove_file(descriptor(tmp.path()).unwrap());
}
