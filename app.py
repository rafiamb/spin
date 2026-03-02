import os
import json
import pandas as pd
import joblib
import spotipy
from spotipy.oauth2 import SpotifyClientCredentials
from openai import OpenAI
from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional
from dotenv import load_dotenv


load_dotenv()

SPOTIFY_CLIENT_ID = os.getenv('SPOTIFY_CLIENT_ID')
SPOTIFY_CLIENT_SECRET = os.getenv('SPOTIFY_CLIENT_SECRET')
OPENAI_API_KEY = os.getenv('OPENAI_API_KEY')
N_RESULTS = 5

app = FastAPI(title='Spin - Song Recommender', version='1.0.0')

print('Loading model...')
knn = joblib.load("model/knn_model.joblib")
scaler = joblib.load("model/scaler.joblib")
df = pd.read_parquet("model/songs.parquet")
with open("model/features.json") as f: FEATURES = json.load(f)

X_scaled = scaler.transform(df[FEATURES].values)
print(f'Model loaded. Dataset: {len(df):,} songs.')


# serves static files
app.mount("/static", StaticFiles(directory="static"), name="static")


# clients
sp = spotipy.Spotify(auth_manager=SpotifyClientCredentials(
   client_id = SPOTIFY_CLIENT_ID,
   client_secret = SPOTIFY_CLIENT_SECRET
))

openai_client = OpenAI(api_key=OPENAI_API_KEY)


# pydantic models (defines shape of API responses)
class Song(BaseModel):
   track_id: str
   track_name: str
   artists: str
   album_name: str
   image:       str
   preview_url: str
   popularity:  int
   similarity:  Optional[float] = None


class SearchResponse(BaseModel):
   results: list[Song]


class RecommendResponse(BaseModel):
   seed: Song
   recommendations: list[Song]
   source: str


# helpers
def enrich_with_spotify(row_dict) -> dict:
   """Fetch album art and preview URL from Spotify for a single track."""
   try:
       q = f"track:{row_dict['track_name']} artist:{row_dict['artists']}"
       results = sp.search(q=q, type='track', limit=1)
       items = results['tracks']['items']
       if items:
           t = items[0]
           row_dict['image'] = t['album']['images'][0]['url'] if t['album']['images'] else ''
           row_dict['album_name']  = t['album']['name'] 
           row_dict['preview_url'] = t.get('preview_url') or ''
           row_dict['track_id'] = t['id']
   except Exception:
       pass
   return row_dict


def song_to_dict(row, similarity=None) -> dict:
   """Converty dataframe row to a dict"""
   d = {
       'track_id': str(row['track_id']),
       'track_name': str(row['track_name']),
       'artists':     str(row['artists']),
       'album_name':  str(row.get('album_name', '')),
       'image':       str(row.get('image', '')),
       'preview_url': str(row.get('preview_url', '')),
       'popularity':  int(row.get('popularity', 0)),
   }
   if similarity is not None:
       d['similarity'] = round(float(similarity), 4)
   return d


def knn_recommend(idx: int, n: int) -> list[dict]:
   """Run KNN from a dataset index and return n recommendations."""
   query_vec = X_scaled[idx].reshape(1, -1)
   distances, indices = knn.kneighbors(query_vec, n_neighbors=n + 5)
   recs = []
   for dist, i in zip(distances[0], indices[0]):
       if i == idx:
           continue
       row = song_to_dict(df.iloc[i], similarity=1 - dist)
       row = enrich_with_spotify(row)
       recs.append(row)
       if len(recs) == n:
           break
   return recs


def chatgpt_recommend(track_name: str, n: int, artists: str = None) -> list[dict]:
   """Ask ChatGPT for similar songs, enrich with Spotify metadata."""
   artist_str = f' by {artists}' if artists else ''
   prompt = f"""Give me {n} songs similar to "{track_name}"{artist_str}.
Return ONLY a JSON array like this, nothing else:
[{{"track_name": "Song Title", "artists": "Artist Name"}}, ...]"""


   response = openai_client.chat.completions.create(
       model='gpt-4o-mini',
       messages=[{'role': 'user', 'content': prompt}]
   )
   suggestions = json.loads(response.choices[0].message.content)


   recs = []
   for s in suggestions:
       row = {
           'track_name':  s['track_name'],
           'artists':     s['artists'],
           'similarity':  None,
           'track_id':    '',
           'album_name':  '',
           'image':       '',
           'preview_url': ''
       }
       recs.append(enrich_with_spotify(row))
   return recs


# routes
@app.get('/')
def root():
   return FileResponse('static/index.html')


@app.get('/api/search', response_model=SearchResponse) # /api seperates API endpoints; returns json data
def search(q: str = Query(default='', description='Search query')):
   if not q.strip():
       return {'results': []}
   mask = (
       df['track_name'].str.lower().str.contains(q.lower(), na=False) |
       df['artists'].str.lower().str.contains(q.lower(), na=False)
   )
   results = df[mask].sort_values('popularity', ascending=False).head(8)
   return {'results': [song_to_dict(r) for _, r in results.iterrows()]}


@app.get('/api/recommend')
def recommend(
   track_id:   str = Query(default='', description='Spotify track ID'),
   track_name: str = Query(default='', description='Song name'),
   artists:    str = Query(default='', description='Artist name'),
):
   if not track_id and not track_name:
       raise HTTPException(status_code=400, detail='Provide at least a track_name or Spotify track_id')

   if track_id:
       mask = df['track_id'] == track_id
       if mask.sum() > 0:
           idx  = mask.idxmax()
           seed = enrich_with_spotify(song_to_dict(df.iloc[idx]))
           return {'seed': seed, 'recommendations': knn_recommend(idx, N_RESULTS), 'source': 'knn'}
 
   mask = df['track_name'].str.lower().str.contains(track_name.lower(), na=False)
   if artists:
       mask &= df['artists'].str.lower().str.contains(artists.lower(), na=False)

   if mask.sum() > 0:
       idx  = mask.idxmax()
       seed = enrich_with_spotify(song_to_dict(df.iloc[idx]))
       return {'seed': seed, 'recommendations': knn_recommend(idx, N_RESULTS), 'source': 'knn'}


   # ── Strategy 3: fall back to ChatGPT if not in dataset ──
   seed = {
       'track_name':  track_name,
       'artists':     artists or '',
       'track_id':    '',
       'album_name':  '',
       'image':       '',
       'preview_url': '',
       'popularity':  0,
   }
   seed = enrich_with_spotify(seed)
   recs = chatgpt_recommend(track_name, N_RESULTS, artists)
   return {'seed': seed, 'recommendations': recs, 'source': 'chatgpt'}
