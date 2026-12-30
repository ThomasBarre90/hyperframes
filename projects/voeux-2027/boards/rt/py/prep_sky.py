import cv2, numpy as np
a=cv2.imread('../sky/kloppenheim_06_puresky.png'); a=cv2.resize(a,(2048,1024),interpolation=cv2.INTER_AREA).astype(np.float32)/255
a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
cv2.imwrite('../sky/light.hdr',a.astype(np.float32)); print(a.mean((0,1)))
