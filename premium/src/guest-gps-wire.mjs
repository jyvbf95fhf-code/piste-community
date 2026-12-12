// Shorter JSON on the wire only. The caller must supply the already authorized
// guest view, never session state. Older viewers receive the original shape.
export const guestFormat='gps-tuples-v1';
function mapTrack(track,convert){
 return track?{...track,segments:track.segments.map(segment=>segment.map(convert))}:track;
}
function pack(p){
 const point=[p.latitude,p.longitude,p.accuracy,p.timestamp];
 if(p.trackingState==='paused')point.push(1);
 return point;
}
function unpack([latitude,longitude,accuracy,timestamp,paused]){
 return {latitude,longitude,accuracy,timestamp,...(paused===1?{trackingState:'paused'}:{})};
}
export function encodeGuestFrame(request,view){
 if(request?.action!=='watch'||request.format!==guestFormat||view?.status!=='live')return view;
 // The current viewer renders poseGps/searchGps. Keep the separate prepared
 // reference and metadata, omit only the redundant coordinate pairs.
 const {pose,search,...frame}=view;
 for(const key of ['poseGps','searchGps'])if(frame[key])frame[key]=mapTrack(frame[key],pack);
 return {...frame,format:guestFormat};
}
export function decodeGuestFrame(data){
 if(data?.format!==guestFormat)return data;
 const {format,...frame}=data;
 for(const key of ['poseGps','searchGps'])if(frame[key])frame[key]=mapTrack(frame[key],unpack);
 return frame;
}
