"""
S3 resume upload utility.

Required env vars (set in .env or deployment config):
  AWS_ACCESS_KEY_ID      – IAM key with s3:PutObject on the bucket
  AWS_SECRET_ACCESS_KEY  – IAM secret
  AWS_S3_BUCKET          – e.g. "intern-flow-resumes"
  AWS_REGION             – e.g. "ap-south-1"

If the env vars are absent the function returns None silently so
the rest of the upload/parse flow still works in development.
"""

import os
from typing import Optional


AWS_BUCKET = os.getenv("AWS_S3_BUCKET", "intern-flow-resumes")
AWS_REGION = os.getenv("AWS_REGION",    "ap-south-1")


def upload_resume_to_s3(local_path: str, object_key: str) -> Optional[str]:
    """
    Upload a local file to S3 and return its URL.

    Args:
        local_path:  Absolute or relative path to the file on disk.
        object_key:  S3 key, e.g. "resumes/2024/uuid_filename.pdf"

    Returns:
        Public S3 URL string on success, or None if S3 is not configured / upload fails.
    """
    access_key = os.getenv("AWS_ACCESS_KEY_ID")
    secret_key = os.getenv("AWS_SECRET_ACCESS_KEY")

    if not access_key or not secret_key:
        # S3 not configured — skip silently in local dev
        print(f"[S3] Skipping upload (AWS creds not set). File: {local_path}")
        return None

    try:
        import boto3
        from botocore.exceptions import ClientError

        s3 = boto3.client(
            "s3",
            region_name=AWS_REGION,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
        )

        # Detect content type from extension
        ext = os.path.splitext(local_path)[1].lower()
        content_types = {
            ".pdf":  "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".doc":  "application/msword",
        }
        content_type = content_types.get(ext, "application/octet-stream")

        s3.upload_file(
            local_path,
            AWS_BUCKET,
            object_key,
            ExtraArgs={"ContentType": content_type},
        )

        url = f"https://{AWS_BUCKET}.s3.{AWS_REGION}.amazonaws.com/{object_key}"
        print(f"[S3] Uploaded → {url}")
        return url

    except ImportError:
        print("[S3] boto3 not installed. Run: pip install boto3")
        return None
    except Exception as e:
        print(f"[S3] Upload failed for {local_path}: {e}")
        return None
