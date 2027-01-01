"""1. Joints out of each clip: 33 points a frame, in the picture and in metres about the hips (MediaPipe Pose, the heavy model).
    python track.py <session folder> <pose_landmarker_heavy.task> [clip ...]"""
import sys, os, subprocess, numpy as np, cv2, mediapipe as mp, json
from mediapipe.tasks import python as T
from mediapipe.tasks.python import vision as V
import session
folder, MODEL = sys.argv[1], sys.argv[2]; S = session.load(folder)
for clip in sys.argv[3:] or S['clips']:
  src, out = os.path.join(folder, S['clips'][clip]['file']), session.path(folder, clip, 'track')
  info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=pts_time', '-of', 'json', src], capture_output=True, text=True).stdout)
  t = np.array([float(f['pts_time']) for f in info['frames'] if 'pts_time' in f])
  size = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation', '-of', 'json', src], capture_output=True, text=True).stdout)['streams'][0]; W, H = size['width'], size['height']
  if abs(int((size.get('side_data_list') or [{}])[0].get('rotation', 0))) % 180 == 90: W, H = H, W      # (a phone films lying down and says how far to turn it)
  W, H = int(round(W * 1920 / max(W, H) / 2)) * 2, int(round(H * 1920 / max(W, H) / 2)) * 2
  raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-fps_mode', 'passthrough', '-vf', f'scale={W}:{H}', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], capture_output=True).stdout
  F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); n = min(len(F), len(t)); F, t = F[:n], t[:n] - t[0]
  opt = lambda mode: V.PoseLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=MODEL), running_mode=mode, num_poses=1, min_pose_detection_confidence=0.3, min_pose_presence_confidence=0.3, min_tracking_confidence=0.3)
  res = {}
  for name, mode in (('image', V.RunningMode.IMAGE), ('video', V.RunningMode.VIDEO)):
      P2 = np.full((n, 33, 4), np.nan); P3 = np.full((n, 33, 4), np.nan)
      with V.PoseLandmarker.create_from_options(opt(mode)) as L:
          for i in range(n):
              im = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(F[i]))
              r = L.detect(im) if name == 'image' else L.detect_for_video(im, int(t[i] * 1000) + i)
              if r.pose_landmarks:
                  P2[i] = [(q.x * W, q.y * H, q.z * W, q.visibility) for q in r.pose_landmarks[0]]; P3[i] = [(q.x, q.y, q.z, q.visibility) for q in r.pose_world_landmarks[0]]
      res[name + '2'], res[name + '3'] = P2, P3
      print(name, 'found in', int(np.isfinite(P2[:, 0, 0]).sum()), 'of', n, 'frames; mean visibility', np.nanmean(P2[..., 3]).round(3))
  d = np.linalg.norm(res['image2'][..., :2] - res['video2'][..., :2], axis=-1); print('image and video modes differ by', np.nanmedian(d).round(1), 'px (median),', np.nanpercentile(d, 95).round(1), 'px (95th)')
  np.savez_compressed(out, t=t, W=W, H=H, **res); print('seconds', t[-1].round(3), 'frame spacing', np.diff(t).min().round(4), np.diff(t).max().round(4))
