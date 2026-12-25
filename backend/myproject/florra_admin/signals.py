from django.db import transaction
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import Product
from .vectorstore_sync import schedule_vectorstore_sync


@receiver(post_save, sender=Product, dispatch_uid="florra_product_saved_sync_vectorstore")
def product_saved_sync_vectorstore(sender, instance, created, raw=False, **kwargs):
    if raw:
        return
    action = "created" if created else "updated"
    transaction.on_commit(
        lambda: schedule_vectorstore_sync(reason=f"product_{action}:{instance.pk}")
    )


@receiver(post_delete, sender=Product, dispatch_uid="florra_product_deleted_sync_vectorstore")
def product_deleted_sync_vectorstore(sender, instance, **kwargs):
    product_id = instance.pk
    transaction.on_commit(
        lambda: schedule_vectorstore_sync(reason=f"product_deleted:{product_id}")
    )
