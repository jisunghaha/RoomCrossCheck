/**
 * document.write를 사용하는 VWorld SDK를 React 문서와 분리된 프레임에서 로딩한다.
 * @param {Object} data 좌표와 서버에서 받은 브라우저용 지도 설정
 * @param {string} channel 프레임마다 새로 발급하는 메시지 식별자
 * @param {string} parentOrigin 메시지를 받을 현재 사이트 출처
 * @return {string} iframe srcDoc용 HTML. 키를 요청 URL의 화면 경로나 브라우저 저장소에 따로 기록하지 않는다.
 */
export function createMapDocument({ location, config }, channel, parentOrigin) {
  const source = new URL("https://map.vworld.kr/js/webglMapInit.js.do");
  source.search = new URLSearchParams({ version: "3.0", apiKey: config.apiKey, domain: config.domain });
  const scriptUrl = source.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const settings = JSON.stringify({ longitude: location.longitude, latitude: location.latitude, channel, parentOrigin })
    .replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>대상 및 주변 건물 3D 지도</title>
<style>html,body,#vmap{width:100%;height:100%;margin:0;overflow:hidden;background:#edf1ed}body{font-family:sans-serif}
#camera-controls{position:absolute;top:12px;left:12px;z-index:100;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 100px)}
#camera-controls button{min-height:40px;padding:8px 10px;border:1px solid #cbd7cb;border-radius:8px;background:white;color:#234936;cursor:pointer}
#camera-controls button:focus-visible{outline:3px solid #234936;outline-offset:2px}
#sunlight-preview{position:absolute;bottom:44px;left:12px;z-index:100;width:300px;max-width:calc(100% - 110px);padding:8px 10px;border:1px solid #cbd7cb;border-radius:8px;background:white;color:#234936;font-size:13px}
#sunlight-preview label{display:flex;align-items:center;gap:6px;min-height:32px;cursor:pointer}
#sunlight-date{min-width:0;max-width:100%;font:inherit;color:inherit}
#sunlight-hour{width:100%;margin:8px 0;accent-color:#234936}
#failure{position:absolute;inset:0;z-index:200;place-content:center;padding:24px;background:#f7f8f4;color:#263b30;text-align:center;display:none}</style>
<script>
const settings=${settings};
let failed=false;
function notify(type){parent.postMessage({type,channel:settings.channel},settings.parentOrigin);}
function mapFailed(){if(failed)return;failed=true;notify('vworld-error');const el=document.getElementById('failure');if(el)el.style.display='grid';}
window.addEventListener('error',function(){mapFailed();});
const deadline=setTimeout(mapFailed,30000);
<\/script>
<script src="${scriptUrl}" onerror="mapFailed()"><\/script></head>
<body><div id="vmap"></div><div id="camera-controls" role="group" aria-label="지도 시점 조절">
<button id="home" type="button">대상 위치로</button>
<button id="rotate-left" type="button" aria-label="화면 중앙을 기준으로 왼쪽 회전">왼쪽 회전</button>
<button id="rotate-right" type="button" aria-label="화면 중앙을 기준으로 오른쪽 회전">오른쪽 회전</button>
<button id="view-above" type="button" aria-label="위에서 내려다보는 각도로 조절">위에서 보기</button>
<button id="view-side" type="button" aria-label="옆에서 바라보는 각도로 조절">옆에서 보기</button></div>
<div id="sunlight-preview" role="group" aria-label="날짜와 시간별 그림자">
<label for="sunlight-date">날짜 <input id="sunlight-date" type="date" min="1900-01-01" max="2100-12-31" aria-label="그림자 기준 날짜 (한국 시간)"></label>
<label for="sunlight-hour">시간 <time id="sunlight-time"></time></label>
<input id="sunlight-hour" type="range" min="0" max="1435" step="5" value="540" aria-label="그림자 기준 시간 (한국 시간)">
<label><input id="show-shadows" type="checkbox" checked>그림자 표시</label></div>
<div id="failure" role="alert">3D 지도를 불러오지 못했습니다. 지도 연결·등록 URL·WebGL 지원을 확인해 주세요.</div>
<script>
try {
  const map=new vw.Map();
  map.setOption({mapId:'vmap',logo:true,navigation:true,
    initPosition:new vw.CameraPosition(new vw.CoordZ(settings.longitude,settings.latitude,1200),new vw.Direction(0,-60,0))});
  vw.ws3dInitCallBack=function(){
    // SDK가 콜백 직후 기본 레이어와 초기 카메라를 설정하므로 그 다음 작업에서 적용한다.
    setTimeout(function(){
    if(failed)return;
    try {
      const viewer=ws3d.viewer;
      const C=Cesium;
      // 브라우저의 시간대와 관계없이 한국 날짜·시간을 UTC+09:00으로 해석한다.
      viewer.clock.shouldAnimate=false;
      const dateInput=document.getElementById('sunlight-date');
      const hourInput=document.getElementById('sunlight-hour');
      const timeOutput=document.getElementById('sunlight-time');
      dateInput.value=new Date(Date.now()+9*60*60*1000).toISOString().slice(0,10);
      let timeFrame=null;
      function applyTime(){
        timeFrame=null;
        if(!dateInput.value||!dateInput.checkValidity())return;
        const minutes=Number(hourInput.value);
        if(!Number.isInteger(minutes)||minutes<0||minutes>1435)return;
        const hours=String(Math.floor(minutes/60)).padStart(2,'0');
        const minute=String(minutes%60).padStart(2,'0');
        const time=hours+':'+minute;
        const iso=dateInput.value+'T'+time+':00+09:00';
        viewer.clock.currentTime=C.JulianDate.fromIso8601(iso);
        timeOutput.dateTime=iso;
        timeOutput.textContent=time+' (한국 시간)';
        hourInput.setAttribute('aria-valuetext',time+' 한국 시간');
        viewer.scene.requestRender();
      }
      hourInput.oninput=function(){
        if(timeFrame===null)timeFrame=requestAnimationFrame(applyTime);
      };
      dateInput.onchange=function(){
        if(timeFrame!==null)cancelAnimationFrame(timeFrame);
        applyTime();
      };
      window.addEventListener('pagehide',function(){if(timeFrame!==null)cancelAnimationFrame(timeFrame);});
      viewer.scene.light=new C.SunLight();
      viewer.scene.globe.enableLighting=true;
      viewer.terrainShadows=C.ShadowMode.ENABLED;
      viewer.shadows=true;
      document.getElementById('show-shadows').onchange=function(){
        viewer.shadows=this.checked;
        viewer.scene.requestRender();
      };
      applyTime();
      const position=C.Cartesian3.fromDegrees(settings.longitude,settings.latitude);
      viewer.entities.add({id:'selected-address',name:'선택한 주소 위치',position,
        point:{pixelSize:15,color:C.Color.fromCssColorString('#e05f39'),outlineColor:C.Color.WHITE,outlineWidth:3,
          heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Infinity},
        label:{text:'선택한 주소',font:'14px sans-serif',fillColor:C.Color.WHITE,outlineColor:C.Color.BLACK,outlineWidth:3,
          style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(0,-26),
          heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Infinity}});
      function targetPosition(){
        const height=viewer.scene.globe.getHeight(C.Cartographic.fromDegrees(settings.longitude,settings.latitude));
        return C.Cartesian3.fromDegrees(settings.longitude,settings.latitude,Number.isFinite(height)?height:0);
      }
      function center(){viewer.camera.cancelFlight();viewer.camera.lookAt(targetPosition(),new C.HeadingPitchRange(0,-Math.PI/4,850));viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);viewer.scene.requestRender();}
      document.getElementById('home').onclick=center;
      function adjustView(headingDelta,pitchDelta){
        const camera=viewer.camera;
        const scene=viewer.scene;
        const screenCenter=new C.Cartesian2(viewer.canvas.clientWidth/2,viewer.canvas.clientHeight/2);
        let target;
        if(scene.pickPositionSupported){
          try{target=scene.pickPosition(screenCenter);}catch(error){}
        }
        if(!target){
          const ray=camera.getPickRay(screenCenter);
          if(ray)target=scene.globe.pick(ray,scene);
        }
        if(!target)return;
        camera.cancelFlight();
        const range=C.Cartesian3.distance(camera.positionWC,target);
        const pitch=Math.max(-85*Math.PI/180,Math.min(-10*Math.PI/180,camera.pitch+pitchDelta));
        camera.lookAt(target,new C.HeadingPitchRange(camera.heading+headingDelta,pitch,range));
        camera.lookAtTransform(C.Matrix4.IDENTITY);
        viewer.scene.requestRender();
      }
      document.getElementById('rotate-left').onclick=function(){adjustView(-Math.PI/12,0);};
      document.getElementById('rotate-right').onclick=function(){adjustView(Math.PI/12,0);};
      document.getElementById('view-above').onclick=function(){adjustView(0,-Math.PI/18);};
      document.getElementById('view-side').onclick=function(){adjustView(0,Math.PI/18);};
      viewer.canvas.addEventListener('webglcontextlost',function(event){event.preventDefault();mapFailed();});
      center();clearTimeout(deadline);notify('vworld-ready');
    } catch(error){mapFailed();}
    },0);
  };
  map.start();
} catch(error){mapFailed();}
<\/script></body></html>`;
}
