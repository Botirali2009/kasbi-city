"""Reads one theme of an Overture Maps release inside a bounding box straight from its public S3 bucket.

  python3 kasbi-fetch.py <release> <theme> <type> <west> <south> <east> <north> <out.parquet>
kasbi-map.py needs segment, building, land_use and water for 65.386,38.907,65.430,38.938. Needs pyarrow.
"""
import sys, os, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq, pyarrow as pa
fs.initialize_s3(fs.S3LogLevel.Off)
REL, theme, typ, w, s, e, n, out = sys.argv[1], sys.argv[2], sys.argv[3], *map(float, sys.argv[4:8]), sys.argv[8]
f = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy'), tls_ca_file_path=os.environ.get('SSL_CERT_FILE','/root/.ccr/ca-bundle.crt'))
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme={theme}/type={typ}/', filesystem=f, format='parquet')
flt = (pc.field('bbox','xmin') < e) & (pc.field('bbox','xmax') > w) & (pc.field('bbox','ymin') < n) & (pc.field('bbox','ymax') > s)
t = d.to_table(filter=flt); pq.write_table(t, out); print(theme, typ, t.num_rows)
