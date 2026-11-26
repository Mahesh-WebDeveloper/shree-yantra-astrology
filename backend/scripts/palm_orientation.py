"""Find the in-plane rotation of one hand from sanitized JPEG bytes on stdin."""

import json
import math
import sys

import cv2
import mediapipe as mp
import numpy as np


def crease_details(rgb, landmarks, degrees):
    height, width = rgb.shape[:2]
    transform = cv2.getRotationMatrix2D(((width - 1) / 2, (height - 1) / 2), -degrees, 1)
    cos, sin = abs(transform[0, 0]), abs(transform[0, 1])
    out_w = round(width * cos + height * sin)
    out_h = round(width * sin + height * cos)
    transform[0, 2] += (out_w - width) / 2
    transform[1, 2] += (out_h - height) / 2
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    aligned = cv2.warpAffine(gray, transform, (out_w, out_h), borderValue=238)

    # Use the palm interior between the wrist and the lowest finger joints.
    # Exclude hand outlines, finger joints and background from local highlights.
    vertices = landmarks[[0, 2, 5, 9, 13, 17]]
    outline = cv2.transform(np.array([vertices], dtype=np.float32), transform)[0]
    outline = cv2.convexHull(outline)
    radius = min(cv2.boundingRect(outline)[2:])
    if radius < 60:
        return []
    mask = np.zeros_like(aligned)
    cv2.fillConvexPoly(mask, outline.round().astype(np.int32), 255)
    inset = max(5, round(radius * 0.08))
    mask = cv2.erode(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (inset, inset)))
    smooth = cv2.GaussianBlur(aligned, (3, 3), 0)
    ridges = cv2.morphologyEx(smooth, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    inside = ridges[mask > 0]
    if inside.size == 0:
        return []
    cutoff = max(8, np.percentile(inside, 92))
    edges = np.uint8((ridges >= cutoff) & (mask > 0)) * 255
    segments = cv2.HoughLinesP(edges, 1, np.pi / 180, threshold=14, minLineLength=max(16, round(radius * 0.15)), maxLineGap=3)
    if segments is None:
        return []
    ranked = []
    for x1, y1, x2, y2 in segments.reshape(-1, 4):
        xs = np.rint(np.linspace(x1, x2, 21)).astype(int)
        ys = np.rint(np.linspace(y1, y2, 21)).astype(int)
        scores = edges[ys, xs]
        if np.count_nonzero(scores) < 16:
            continue
        score = np.mean(ridges[ys, xs]) * math.sqrt(math.hypot(x2 - x1, y2 - y1))
        ranked.append((score, int(x1), int(y1), int(x2), int(y2)))
    selected = []
    for _, x1, y1, x2, y2 in sorted(ranked, reverse=True):
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        if any(math.hypot(mx - (a + c) / 2, my - (b + d) / 2) < 15 for a, b, c, d in selected):
            continue
        selected.append((x1, y1, x2, y2))
        if len(selected) == 5:
            break
    return [[{"x": x1 / out_w, "y": y1 / out_h}, {"x": x2 / out_w, "y": y2 / out_h}] for x1, y1, x2, y2 in selected]


def inspect_hand(image, model):
    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=model),
        num_hands=2,
        min_hand_detection_confidence=0.55,
        min_hand_presence_confidence=0.6,
    )
    with mp.tasks.vision.HandLandmarker.create_from_options(options) as detector:
        # The model can find rotated hands. Quarter turns also cover detector misses.
        for quarter_turns in (0, 1, 3, 2):
            oriented = np.ascontiguousarray(np.rot90(image, quarter_turns))
            result = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=oriented))
            hands = result.hand_landmarks
            if len(hands) > 1:
                return {"multiple": True}
            if not hands:
                continue

            hand = hands[0]
            full_hand = all(0.03 <= p.x <= 0.97 and 0.03 <= p.y <= 0.97 for p in hand)
            wrist = hand[0]
            knuckles = [hand[index] for index in (5, 9, 13)]
            height, width = oriented.shape[:2]
            dx = (sum(point.x for point in knuckles) / len(knuckles) - wrist.x) * width
            dy = (sum(point.y for point in knuckles) / len(knuckles) - wrist.y) * height
            if not (math.isfinite(dx) and math.isfinite(dy)) or math.hypot(dx, dy) < 24:
                continue
            degrees = math.degrees(math.atan2(-dx, -dy)) - quarter_turns * 90
            degrees = round((degrees + 180) % 360 - 180)
            if abs(degrees) < 7:
                degrees = 0
            points = np.array([(p.x * (width - 1), p.y * (height - 1)) for p in hand])
            for _ in range(quarter_turns):
                points = np.column_stack((height - 1 - points[:, 1], points[:, 0]))
                width, height = height, width
            return {"rotation": degrees, "details": crease_details(image, points, degrees), "fullHand": full_hand}
    return {"found": False}


def main():
    jpeg = np.frombuffer(sys.stdin.buffer.read(), dtype=np.uint8)
    bgr = cv2.imdecode(jpeg, cv2.IMREAD_COLOR)
    if bgr is None:
        print(json.dumps(None))
        return
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    print(json.dumps(inspect_hand(rgb, sys.argv[1])))


if __name__ == "__main__":
    main()
