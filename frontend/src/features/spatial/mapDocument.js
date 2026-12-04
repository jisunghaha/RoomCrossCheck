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
#home{position:absolute;top:12px;left:12px;z-index:100;padding:10px 14px;border:1px solid #cbd7cb;border-radius:8px;background:white;color:#234936;cursor:pointer}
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
<body><div id="vmap"></div><button id="home" type="button">대상 위치로</button>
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
      const position=C.Cartesian3.fromDegrees(settings.longitude,settings.latitude);
      viewer.entities.add({id:'selected-address',name:'선택한 주소 위치',position,
        point:{pixelSize:15,color:C.Color.fromCssColorString('#e05f39'),outlineColor:C.Color.WHITE,outlineWidth:3,
          heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Infinity},
        label:{text:'선택한 주소',font:'14px sans-serif',fillColor:C.Color.WHITE,outlineColor:C.Color.BLACK,outlineWidth:3,
          style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(0,-26),
          heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Infinity}});
      function center(){viewer.camera.cancelFlight();viewer.camera.lookAt(position,new C.HeadingPitchRange(0,-Math.PI/4,850));viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);}
      document.getElementById('home').onclick=center;
      const detailed=map.getLayerElement('facility_build');
      const combined=map.getLayerElement('facility_build_all');
      if(combined){if(detailed)detailed.hide();combined.show();}
      else if(detailed)detailed.show();
      viewer.canvas.addEventListener('webglcontextlost',function(event){event.preventDefault();mapFailed();});
      center();clearTimeout(deadline);notify('vworld-ready');
    } catch(error){mapFailed();}
    },0);
  };
  map.start();
} catch(error){mapFailed();}
<\/script></body></html>`;
}
