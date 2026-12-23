import { Navigate, useLocation, useParams } from 'react-router-dom'
import { feedPostPath } from '../lib/sharePost'

/** Old gallery post URLs redirect to the short `/p/:postId` path. */
export function LegacyGalleryPostRedirect() {
  const { groupId, postId } = useParams()
  const location = useLocation()
  return <Navigate to={feedPostPath(groupId, postId)} replace state={location.state} />
}
