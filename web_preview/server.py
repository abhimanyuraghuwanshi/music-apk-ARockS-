import http.server
import socketserver
import urllib.request
import urllib.parse
import json
import re
import os

PORT = int(os.environ.get('PORT', 3000))

def fetch_youtube_search(query, continuation=None):
    url = 'https://www.youtube.com/youtubei/v1/search'
    if continuation:
        payload = json.dumps({
            'context': {
                'client': {
                    'clientName': 'WEB',
                    'clientVersion': '2.20240901.01.00',
                    'hl': 'en',
                    'gl': 'US'
                }
            },
            'continuation': continuation
        }).encode('utf-8')
    else:
        payload = json.dumps({
            'context': {
                'client': {
                    'clientName': 'WEB',
                    'clientVersion': '2.20240901.01.00',
                    'hl': 'en',
                    'gl': 'US'
                }
            },
            'query': query
        }).encode('utf-8')
    
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
            'Content-Type': 'application/json'
        }
    )
    
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            
        results = []
        next_continuation = None

        if continuation:
            # Continuation response structure
            cmds = data.get('onResponseReceivedCommands', [])
            for c in cmds:
                c_items = c.get('appendContinuationItemsAction', {}).get('continuationItems', [])
                for cit in c_items:
                    if 'itemSectionRenderer' in cit:
                        items = cit['itemSectionRenderer'].get('contents', [])
                        for it in items:
                            if 'videoRenderer' in it:
                                vr = it['videoRenderer']
                                vid = vr.get('videoId')
                                title = vr.get('title', {}).get('runs', [{}])[0].get('text', '')
                                author = vr.get('ownerText', {}).get('runs', [{}])[0].get('text', '')
                                duration = vr.get('lengthText', {}).get('simpleText', '')
                                thumbs = vr.get('thumbnail', {}).get('thumbnails', [])
                                thumb = thumbs[-1].get('url', '') if thumbs else f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
                                if vid and title:
                                    results.append({
                                        'id': vid,
                                        'title': title,
                                        'artist': author,
                                        'duration': duration,
                                        'thumbnail': thumb
                                    })
                    elif 'continuationItemRenderer' in cit:
                        next_continuation = cit['continuationItemRenderer'].get('continuationEndpoint', {}).get('continuationCommand', {}).get('token')
        else:
            # Initial search response structure
            sec_list = data.get('contents', {}).get('twoColumnSearchResultsRenderer', {}).get('primaryContents', {}).get('sectionListRenderer', {})
            tabs = sec_list.get('contents', [])
            for sec in tabs:
                if 'itemSectionRenderer' in sec:
                    items = sec.get('itemSectionRenderer', {}).get('contents', [])
                    for it in items:
                        if 'videoRenderer' in it:
                            vr = it['videoRenderer']
                            vid = vr.get('videoId')
                            title = vr.get('title', {}).get('runs', [{}])[0].get('text', '')
                            author = vr.get('ownerText', {}).get('runs', [{}])[0].get('text', '')
                            duration = vr.get('lengthText', {}).get('simpleText', '')
                            thumbs = vr.get('thumbnail', {}).get('thumbnails', [])
                            thumb = thumbs[-1].get('url', '') if thumbs else f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
                            if vid and title:
                                results.append({
                                    'id': vid,
                                    'title': title,
                                    'artist': author,
                                    'duration': duration,
                                    'thumbnail': thumb
                                })
                elif 'continuationItemRenderer' in sec:
                    next_continuation = sec['continuationItemRenderer'].get('continuationEndpoint', {}).get('continuationCommand', {}).get('token')

        return {'results': results, 'continuation': next_continuation}
    except Exception as e:
        print("Search error:", e)
        return {'results': [], 'continuation': None}

def fetch_suggestions(query):
    url = 'https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&q=' + urllib.parse.quote(query)
    req = urllib.request.Request(
        url,
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            content = resp.read().decode('utf-8')
            start = content.find('[[')
            end = content.rfind(']]')
            if start != -1 and end != -1:
                arr = json.loads(content[start:end+2])
                return [item[0] for item in arr if isinstance(item, list) and len(item) > 0]
    except Exception as e:
        print("Suggestion error:", e)
    return []

def fetch_video_details(video_id):
    url = 'https://www.youtube.com/youtubei/v1/player'
    payload = json.dumps({
        'context': {'client': {'clientName': 'WEB', 'clientVersion': '2.20240901.01.00', 'hl': 'en', 'gl': 'US'}},
        'videoId': video_id
    }).encode('utf-8')
    req = urllib.request.Request(url, data=payload, headers={'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        vd = data.get('videoDetails', {})
        mf = data.get('microformat', {}).get('playerMicroformatRenderer', {})
        
        # Format views
        views_raw = int(vd.get('viewCount', 0) or 0)
        if views_raw >= 1_000_000_000:
            views_str = f"{views_raw / 1_000_000_000:.1f}B views"
        elif views_raw >= 1_000_000:
            views_str = f"{views_raw / 1_000_000:.1f}M views"
        elif views_raw >= 1_000:
            views_str = f"{views_raw / 1_000:.1f}K views"
        elif views_raw > 0:
            views_str = f"{views_raw} views"
        else:
            views_str = "N/A"

        # Format release date
        pub_date = mf.get('publishDate', '')
        if pub_date and 'T' in pub_date:
            pub_date = pub_date.split('T')[0]

        return {
            'id': video_id,
            'title': vd.get('title', ''),
            'artist': vd.get('author', ''),
            'channelId': vd.get('channelId', ''),
            'category': mf.get('category', 'Music'),
            'publishDate': pub_date,
            'viewCount': views_str,
            'keywords': vd.get('keywords', [])[:10],
            'shortDescription': vd.get('shortDescription', '')[:800],
            'lengthSeconds': vd.get('lengthSeconds', '')
        }
    except Exception as e:
        print("Details fetch error:", e)
        return None

def fetch_related(video_id):
    url = 'https://www.youtube.com/youtubei/v1/next'
    payload = json.dumps({
        'context': {'client': {'clientName': 'WEB', 'clientVersion': '2.20240901.01.00', 'hl': 'en', 'gl': 'US'}},
        'videoId': video_id
    }).encode('utf-8')
    req = urllib.request.Request(url, data=payload, headers={'User-Agent': 'Mozilla/5.0', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        
        sec = data.get('contents', {}).get('twoColumnWatchNextResults', {}).get('secondaryResults', {}).get('secondaryResults', {})
        items = sec.get('results', [])
        results = []
        for it in items:
            if 'lockupViewModel' in it:
                vm = it['lockupViewModel']
                vid = vm.get('contentId')
                meta = vm.get('metadata', {}).get('lockupMetadataViewModel', {})
                title = meta.get('title', {}).get('content')
                rows = meta.get('metadata', {}).get('contentMetadataViewModel', {}).get('metadataRows', [])
                artist = 'YouTube Artist'
                if rows:
                    parts = rows[0].get('metadataParts', [])
                    if parts:
                        artist = parts[0].get('text', {}).get('content', 'YouTube Artist')
                thumbs = vm.get('contentImage', {}).get('thumbnailViewModel', {}).get('image', {}).get('sources', [])
                thumb = thumbs[-1].get('url') if thumbs else f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'
                if vid and title:
                    results.append({'id': vid, 'title': title, 'artist': artist, 'thumbnail': thumb})
            elif 'compactVideoRenderer' in it:
                vr = it['compactVideoRenderer']
                vid = vr.get('videoId')
                title = vr.get('title', {}).get('simpleText') or vr.get('title', {}).get('runs', [{}])[0].get('text')
                author = vr.get('shortBylineText', {}).get('runs', [{}])[0].get('text', 'YouTube Artist')
                thumbs = vr.get('thumbnail', {}).get('thumbnails', [])
                thumb = thumbs[-1].get('url') if thumbs else f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'
                if vid and title:
                    results.append({'id': vid, 'title': title, 'artist': author, 'thumbnail': thumb})
        return results
    except Exception as e:
        print("Related fetch error:", e)
        return []

class MusicAppHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query_params = urllib.parse.parse_qs(parsed.query)

        if path == '/api/search':
            q = query_params.get('q', [''])[0]
            token = query_params.get('continuation', [None])[0]
            data = fetch_youtube_search(q, continuation=token) if (q or token) else {'results': [], 'continuation': None}
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(data).encode('utf-8'))
            return

        elif path == '/api/suggestions':
            q = query_params.get('q', [''])[0]
            suggestions = fetch_suggestions(q) if q else []
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'suggestions': suggestions}).encode('utf-8'))
            return

        elif path == '/api/related':
            vid = query_params.get('id', [''])[0]
            related = fetch_related(vid) if vid else []
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'results': related}).encode('utf-8'))
            return

        elif path == '/api/details':
            vid = query_params.get('id', [''])[0]
            details = fetch_video_details(vid) if vid else None
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'details': details}).encode('utf-8'))
            return

        elif path == '/api/stream':
            vid = query_params.get('id', [''])[0]
            stream_info = None
            if vid:
                try:
                    p_url = 'https://www.youtube.com/youtubei/v1/player'
                    p_payload = json.dumps({
                        'context': {
                            'client': {
                                'clientName': 'ANDROID_VR',
                                'clientVersion': '1.56.21',
                                'deviceMake': 'Oculus',
                                'deviceModel': 'Quest 3',
                                'hl': 'en',
                                'gl': 'US'
                            }
                        },
                        'videoId': vid
                    }).encode('utf-8')
                    p_req = urllib.request.Request(
                        p_url,
                        data=p_payload,
                        headers={
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                            'Content-Type': 'application/json'
                        }
                    )
                    with urllib.request.urlopen(p_req, timeout=10) as resp:
                        p_data = json.loads(resp.read().decode('utf-8'))
                    adaptive = p_data.get('streamingData', {}).get('adaptiveFormats', [])
                    best_url = None
                    best_mime = 'audio/mp4'
                    max_br = 0
                    for fmt in adaptive:
                        mime = fmt.get('mimeType', '')
                        if mime.startswith('audio/'):
                            br = fmt.get('bitrate', 0)
                            u = fmt.get('url')
                            if u and br > max_br:
                                max_br = br
                                best_url = u
                                best_mime = mime
                    if best_url:
                        stream_info = {'url': best_url, 'mimeType': best_mime, 'bitrate': max_br}
                except Exception as ex:
                    print("Stream fetch error:", ex)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(stream_info or {}).encode('utf-8'))
            return

        elif path == '/api/download-audio':
            vid = query_params.get('id', [''])[0]
            if not vid:
                self.send_response(400)
                self.end_headers()
                return

            try:
                # 1. Resolve stream URL
                p_url = 'https://www.youtube.com/youtubei/v1/player'
                p_payload = json.dumps({
                    'context': {
                        'client': {
                            'clientName': 'ANDROID_VR',
                            'clientVersion': '1.56.21',
                            'deviceMake': 'Oculus',
                            'deviceModel': 'Quest 3',
                            'hl': 'en',
                            'gl': 'US'
                        }
                    },
                    'videoId': vid
                }).encode('utf-8')
                p_req = urllib.request.Request(
                    p_url,
                    data=p_payload,
                    headers={
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                        'Content-Type': 'application/json'
                    }
                )
                with urllib.request.urlopen(p_req, timeout=10) as resp:
                    p_data = json.loads(resp.read().decode('utf-8'))
                adaptive = p_data.get('streamingData', {}).get('adaptiveFormats', [])
                best_url = None
                best_mime = 'audio/mp4'
                max_br = 0
                for fmt in adaptive:
                    mime = fmt.get('mimeType', '')
                    if mime.startswith('audio/'):
                        br = fmt.get('bitrate', 0)
                        u = fmt.get('url')
                        if u and br > max_br:
                            max_br = br
                            best_url = u
                            best_mime = mime

                if not best_url:
                    self.send_response(404)
                    self.end_headers()
                    return

                # 2. Proxy the audio stream directly with CORS enabled
                a_req = urllib.request.Request(
                    best_url,
                    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
                )
                with urllib.request.urlopen(a_req, timeout=20) as a_resp:
                    self.send_response(200)
                    self.send_header('Content-Type', best_mime)
                    self.send_header('Access-Control-Allow-Origin', '*')
                    cl = a_resp.headers.get('Content-Length')
                    if cl:
                        self.send_header('Content-Length', cl)
                    self.end_headers()
                    # Stream chunks
                    while True:
                        chunk = a_resp.read(64 * 1024)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                return
            except Exception as ex:
                print("Download audio proxy error:", ex)
                self.send_response(500)
                self.end_headers()
                return

        elif path == '/api/trending':
            data = fetch_youtube_search('Top Music Hits 2026')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'results': data.get('results', [])}).encode('utf-8'))
            return

        elif path == '/' or path == '/index.html':
            self.path = '/public/index.html'
        elif not path.startswith('/public/'):
            # Serve files from public folder if they exist
            public_candidate = os.path.join(base_dir, 'public' + path)
            if os.path.exists(public_candidate) and os.path.isfile(public_candidate):
                self.path = '/public' + path

        return super().do_GET()

if __name__ == '__main__':
    base_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(base_dir)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), MusicAppHandler) as httpd:
        print(f"==================================================")
        print(f"🎵 My Music Player running at http://localhost:{PORT}")
        print(f"==================================================")
        httpd.serve_forever()
