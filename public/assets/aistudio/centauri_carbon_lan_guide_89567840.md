# Elegoo Centauri Carbon (original): LAN printing from a web app (pen plotter)

Printer: 192.168.1.3 (its web page opens on the phone; phone 192.168.1.4). Make the IP editable.
Status: protocol taken from community docs and source reading. **Not yet tested on this printer.** Centauri Carbon 2 uses a different protocol (MQTT).

## 1. Browser rules for the hosted version
- Use HTTPS and put the **private IP literal** in URLs. Chrome then allows `ws://192.168.x.x` and `http://192.168.x.x` after the user grants the **Local Network Access** permission.
- Use `fetch(url, {targetAddressSpace: 'local', ...})`. Do NOT pass that option to `new WebSocket` for an IP literal (not needed; older browsers throw).
- An `http://` hosted page is denied this permission automatically in current Chrome.
- If the app runs inside an iframe (preview panes), the iframe needs `allow="local-network-access"`; otherwise open it top-level.
- Test in Chrome, not an in-app file viewer. iOS/Safari behaviour was not checked.
- Reading HTTP responses needs CORS headers from the printer (unverified). Try `mode:'cors'` once; if it fails, use `mode:'no-cors'` (request is sent, response unreadable).
- Fallback if the browser still blocks: a small local bridge (Node/Python) on the same LAN that serves the app over http and proxies `/ws` and `/upload` to the printer.

## 2. Endpoints
- Control/status: `ws://<ip>:3030/websocket` (no auth, no TLS)
- Upload: `POST http://<ip>:3030/uploadFile/upload`
- Discovery: UDP `M99999` to port 3000 (not possible from a browser; a bridge can use it)
- Limits: 5 concurrent WebSockets; idle socket closes after ~60 s. Keep ONE socket, poll every 10 s, reconnect on drop.

## 3. Message envelope
```json
{"Id":"<32 hex>","Topic":"sdcp/request/<MainboardID>",
 "Data":{"Cmd":0,"Data":{},"RequestID":"<32 hex>","MainboardID":"<MainboardID>","TimeStamp":0,"From":1}}
```
Replies arrive on `sdcp/response/<id>` echoing `RequestID`, result in `Data.Data.Ack`. Status is pushed on `sdcp/status/<id>`.
MainboardID: read it from any incoming message. The current code first sends Cmd 0 with an empty ID; **this is an assumption**. If nothing comes back, provide a manual ID field or get it from UDP discovery.

## 4. Commands (send ONLY these; unknown or incomplete commands can crash the printer)
| Cmd | Meaning | Data |
|---|---|---|
| 0 | status | {} |
| 1 | attributes | {} |
| 128 | start print | all six fields, below |
| 129 / 131 | pause / resume | {} |
| 130 | stop (confirm with user) | {} |

```json
{"Filename":"pen_123.gcode","StartLayer":0,"Calibration_switch":0,"PrintPlatformType":0,"Tlp_Switch":0,"slot_map":[]}
```
`Calibration_switch` MUST stay 0 (no bed levelling with a pen).
Ack: 0 OK, 1 busy, 2 file not found, 3 MD5 failed, 4 read failed, 5 invalid format, 6 model mismatch.

## 5. Upload
multipart/form-data, chunks of at most 1 MiB, sent in order. Fields per chunk:
`S-File-MD5` (MD5 of the WHOLE file, hex), `Check`=1, `Offset`, `Uuid` (same for all chunks), `TotalSize`, `File` (the chunk, with the file name).
Success response `code == "000000"` (if readable). Wait at least 1 s after the last chunk before Cmd 128. Whether the printer accepts raw G-code without a slicer header is unverified.

## 6. Status
- `Status.CurrentStatus` (may be a number or array): 0 idle, 1 printing, 2 file transfer, 8 file check, 9 homing. **Start only when 0.**
- `Status.PrintInfo.Status`: 0 idle, 1 homing, 5 pausing, 6 paused, 7 stopping, 8 stopped, 9 complete, 13 printing, 14 error, 15 levelling, 16 preheating.
- Also `Progress` (0-100), `CurrentTicks`/`TotalTicks` (seconds), `Filename`, `TempOfNozzle`, `TempOfHotbed`.
- Confirm a start by status showing printing, not by Ack alone. Never auto-resend a start.

## 7. Print flow
connect → receive status → require idle → user confirms "pen removed, I am at the printer" → build G-code → MD5 → upload → wait 1.5 s → Cmd 128 → watch status.

## 8. Safety (do not remove)
- The printer homes Z by touching the bed with the nozzle: the pen must NOT be mounted during homing. The G-code waits so the user can insert it afterwards.
- No bed levelling, no extrusion. Keep the hotend fan running.
- Pause/stop may move the head and drag the pen (behaviour unverified).
- First test: upload only, check the file on the printer screen, then run a small square with a hand on the stop button.

## 9. Test plan
1. Connect; log every raw message (confirms MainboardID and field names).
2. Cmd 0 → status. 3. Upload only. 4. Dry run without the pen. 5. Real small square.

The existing implementation is at the end of `pen_plotter.html` (functions `md5`, `cmd`, `send`, `build`). Change the G-code generator only if the user asks.

## 10. G-code generator currently used (source of truth for settings)
`V(name)` reads the UI setting.
```js
function gcode(lines,ox,oy){const z=V('tip')+V('th')-V('press'),down=z.toFixed(2),up=(z+V('hop')).toFixed(2),T=V('temp');
 const [bw,bh]=bed();const bad=lines.some(l=>l.some(([x,y])=>{const nx=x-ox,ny=y-oy;return x<0||x>bw||y<0||y>bh||nx<0||nx>bw||ny<0||ny>bh||(nx>246&&ny<20)}));
 if(bad){note='جزء من الرسمة في المنطقة الحمرا أو برّه البيد. حرّكه أو صغّره.';draw();return null}
 const base=V('tip')+V('th');const xy=([x,y])=>`X${(x-ox).toFixed(2)} Y${(y-oy).toFixed(2)}`,vt=V('vt')*60|0,vd=V('vd')*60|0;
 const g=['M400','M220 S100','M221 S100','M140 S0','M106 S0','G90','G28','G1 Z30 F600','G1 X128 Y128 F6000',
  ...(T?[`M104 S${T}`]:['M104 S0']),'M400',`G4 P${V('wait')*1000|0}`,...(T?[`M109 S${T}`]:[]),'M83','G92 E0',';LAYER_COUNT:1',';LAYER:0'];
 lines.forEach((l,i)=>{g.push(`M204 S${V('acct')}`,`G1 ${xy(l[0])} F${vt}`);if(!i)g.push(`G1 Z${up} F600`);g.push(`G1 Z${l.pr==null?down:(base-l.pr).toFixed(2)} F600`,`M204 S${V('acc')}`);l.slice(1).forEach(q=>g.push(`G1 ${xy(q)} F${l.v?l.v*60|0:vd}`));g.push(`G1 Z${up} F600`)});
 g.push('M400','G90','G1 Z60 F600','G1 X128 Y250 F6000','M104 S0','M140 S0','M106 S0','M106 P2 S0','M106 P3 S0','M84');return g.join('\n')+'\n'}
```
